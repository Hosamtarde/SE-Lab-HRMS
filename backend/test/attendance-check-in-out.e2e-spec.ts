import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { AttendanceRecordResponse } from '../src/attendance/attendance.types';
import { toLocalMoment } from '../src/attendance/clock';
import { AttendanceRecord } from '../src/attendance/entities/attendance-record.entity';
import { LoginResponse } from '../src/auth/auth.types';
import { Role } from '../src/common/enums/role.enum';
import {
  createAuthTestApp,
  TEST_ADMIN,
  TEST_EMPLOYEE,
  TEST_MANAGER,
} from './utils/auth-test-app';
import { bodyOf, messageOf } from './utils/response-body';

const ROLES = [Role.Employee, Role.Manager, Role.HRAdmin];
const PATHS = {
  checkIn: '/api/attendance/check-in',
  checkOut: '/api/attendance/check-out',
  today: '/api/attendance/today',
};
const TIME = /^\d{2}:\d{2}:\d{2}$/;

// Values a client might try to send; the server must ignore all of them.
const FORGED_BODY = (userId: number) => ({
  userId,
  attendanceDate: '2000-01-01',
  checkInTime: '01:00:00',
  checkOutTime: '02:00:00',
  workingHours: 99,
});

// The server's local date and time, read the same way as the backend.
const serverNow = () => toLocalMoment(new Date());

// Waits for the next full second, so a check-out is later than the check-in.
const nextSecond = () =>
  new Promise((resolve) => setTimeout(resolve, 1020 - (Date.now() % 1000)));

describe('Attendance check-in and check-out (e2e)', () => {
  let app: INestApplication<App>;
  let dataSource: DataSource;
  const tokens = {} as Record<Role, string>;
  const userIds = {} as Record<Role, number>;

  function send(method: 'get' | 'post', path: string, token?: string) {
    const req = request(app.getHttpServer())[method](path);
    if (token) {
      req.set('Authorization', `Bearer ${token}`);
    }
    return req;
  }

  const findRows = (userId: number) =>
    dataSource.manager.find(AttendanceRecord, {
      where: { userId },
      order: { attendanceId: 'ASC' },
    });

  beforeAll(async () => {
    app = await createAuthTestApp();
    dataSource = app.get(DataSource);

    const accounts = [
      [Role.Employee, TEST_EMPLOYEE],
      [Role.Manager, TEST_MANAGER],
      [Role.HRAdmin, TEST_ADMIN],
    ] as const;
    for (const [role, credentials] of accounts) {
      const res = await request(app.getHttpServer())
        .post('/api/auth/login')
        .send(credentials)
        .expect(200);
      tokens[role] = bodyOf<LoginResponse>(res).token;
      userIds[role] = bodyOf<LoginResponse>(res).user.userId;
    }
  }, 60000);

  afterAll(async () => {
    await app?.close();
  });

  describe('without a token', () => {
    it.each([
      ['post', PATHS.checkIn],
      ['post', PATHS.checkOut],
      ['get', PATHS.today],
    ] as const)('answers 401 for %s %s', async (method, path) => {
      expect((await send(method, path)).status).toBe(401);
    });

    it('wrote no attendance rows', async () => {
      expect(await dataSource.manager.count(AttendanceRecord)).toBe(0);
    });
  });

  describe.each(ROLES)('%s', (role) => {
    let attendanceId: number;
    let checkInTime: string;

    it('sees an empty today before checking in', async () => {
      const res = await send('get', PATHS.today, tokens[role]);

      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        attendanceDate: serverNow().date,
        checkInTime: null,
        checkOutTime: null,
        workingHours: null,
      });
    });

    it('cannot check out before checking in', async () => {
      const res = await send('post', PATHS.checkOut, tokens[role]);

      expect(res.status).toBe(400);
      expect(messageOf(res)).toBe('You must check in before you check out');
      expect(await findRows(userIds[role])).toHaveLength(0);
    });

    it("checks in for the token's user with the server's date and time", async () => {
      // Another user's id and made-up times in the body.
      const otherUserId =
        userIds[role === Role.Employee ? Role.HRAdmin : Role.Employee];
      const before = serverNow();
      const res = await send('post', PATHS.checkIn, tokens[role]).send(
        FORGED_BODY(otherUserId),
      );
      const after = serverNow();

      expect(res.status).toBe(201);
      expect(res.body).toEqual({
        attendanceId: expect.any(Number) as number,
        attendanceDate: before.date,
        checkInTime: expect.stringMatching(TIME) as string,
        checkOutTime: null,
        workingHours: null,
      });
      ({ attendanceId, checkInTime } = bodyOf<{
        attendanceId: number;
        checkInTime: string;
      }>(res));
      expect(checkInTime >= before.time && checkInTime <= after.time).toBe(
        true,
      );

      const rows = await findRows(userIds[role]);
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({
        attendanceId,
        userId: userIds[role],
        attendanceDate: before.date,
        checkInTime,
        checkOutTime: null,
        workingHours: null,
      });
      expect(
        await dataSource.manager.countBy(AttendanceRecord, {
          attendanceDate: '2000-01-01',
        }),
      ).toBe(0);
    });

    it('sees the check-in in today', async () => {
      const res = await send('get', PATHS.today, tokens[role]);

      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        attendanceId,
        attendanceDate: serverNow().date,
        checkInTime,
        checkOutTime: null,
        workingHours: null,
      });
    });

    it("checks out with the server's time, later than the check-in", async () => {
      await nextSecond();
      const before = serverNow();
      const res = await send('post', PATHS.checkOut, tokens[role]).send(
        FORGED_BODY(userIds[Role.HRAdmin]),
      );
      const after = serverNow();

      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        attendanceId,
        attendanceDate: before.date,
        checkInTime,
        checkOutTime: expect.stringMatching(TIME) as string,
        workingHours: expect.any(Number) as number,
      });
      const { checkOutTime } = bodyOf<{ checkOutTime: string }>(res);
      expect(checkOutTime > checkInTime).toBe(true);
      expect(checkOutTime >= before.time && checkOutTime <= after.time).toBe(
        true,
      );

      const rows = await findRows(userIds[role]);
      expect(rows).toHaveLength(1);
      // The forged workingHours of the body is ignored.
      expect(bodyOf<AttendanceRecordResponse>(res).workingHours).not.toBe(99);
      expect(rows[0]).toMatchObject({
        attendanceId,
        checkInTime,
        checkOutTime,
        workingHours: bodyOf<AttendanceRecordResponse>(res).workingHours,
      });
    });

    it('sees the check-out in today', async () => {
      const res = await send('get', PATHS.today, tokens[role]);

      expect(res.status).toBe(200);
      expect(bodyOf<AttendanceRecordResponse>(res).attendanceId).toBe(
        attendanceId,
      );
      expect(bodyOf<AttendanceRecordResponse>(res).checkOutTime).toMatch(TIME);
    });

    it('cannot check out a second time', async () => {
      const [{ checkOutTime }] = await findRows(userIds[role]);
      await nextSecond();

      const res = await send('post', PATHS.checkOut, tokens[role]);

      expect(res.status).toBe(409);
      expect(messageOf(res)).toBe('You have already checked out today');
      const rows = await findRows(userIds[role]);
      expect(rows).toHaveLength(1);
      expect(rows[0].checkOutTime).toBe(checkOutTime);
    });
  });

  describe('two users', () => {
    // A fresh day state for both: the rows written above are removed.
    beforeAll(async () => {
      await dataSource.manager.clear(AttendanceRecord);
    });

    it("do not see each other's records", async () => {
      const checkIn = await send('post', PATHS.checkIn, tokens[Role.Employee]);
      expect(checkIn.status).toBe(201);

      const employeeToday = await send(
        'get',
        PATHS.today,
        tokens[Role.Employee],
      );
      expect(bodyOf<AttendanceRecordResponse>(employeeToday).attendanceId).toBe(
        bodyOf<AttendanceRecordResponse>(checkIn).attendanceId,
      );

      const managerToday = await send('get', PATHS.today, tokens[Role.Manager]);
      expect(managerToday.body).toEqual({
        attendanceDate: serverNow().date,
        checkInTime: null,
        checkOutTime: null,
        workingHours: null,
      });
    });

    it('cannot check out on the record of another user', async () => {
      const res = await send('post', PATHS.checkOut, tokens[Role.Manager]);

      expect(res.status).toBe(400);
      expect(messageOf(res)).toBe('You must check in before you check out');
      const [employeeRow] = await findRows(userIds[Role.Employee]);
      expect(employeeRow.checkOutTime).toBeNull();
    });
  });
});
