import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { DataSource, QueryFailedError } from 'typeorm';
import { AttendanceRecordResponse } from '../src/attendance/attendance.types';
import { Clock, LocalMoment } from '../src/attendance/clock';
import { AttendanceRecord } from '../src/attendance/entities/attendance-record.entity';
import { LoginResponse } from '../src/auth/auth.types';
import {
  createAuthTestApp,
  TEST_EMPLOYEE,
  TEST_MANAGER,
} from './utils/auth-test-app';
import { bodyOf, messageOf } from './utils/response-body';

const PATHS = {
  checkIn: '/api/attendance/check-in',
  checkOut: '/api/attendance/check-out',
  today: '/api/attendance/today',
};
const DAY = '2026-03-10';
const NEXT_DAY = '2026-03-11';
const INDEX = 'IDX_ea65ccd7b401c87400170af2d8';

describe('Attendance: one check-in and one check-out per day (e2e)', () => {
  let app: INestApplication<App>;
  let dataSource: DataSource;
  // The server clock is fixed to this moment in every test.
  let now: LocalMoment;
  const tokens = { employee: '', manager: '' };
  const userIds = { employee: 0, manager: 0 };

  const send = (method: 'get' | 'post', path: string, token: string) =>
    request(app.getHttpServer())
      [method](path)
      .set('Authorization', `Bearer ${token}`);

  const findRows = (userId: number, attendanceDate = DAY) =>
    dataSource.manager.find(AttendanceRecord, {
      where: { userId, attendanceDate },
    });

  // The unique flag and columns of the (user_id, attendance_date) index.
  async function readIndex(): Promise<{ unique: boolean; columns: string }> {
    const [row] = await dataSource.query<
      { nonUnique: string | number; columns: string }[]
    >(
      'SELECT MIN(NON_UNIQUE) AS nonUnique, GROUP_CONCAT(COLUMN_NAME ORDER BY SEQ_IN_INDEX) AS columns FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND INDEX_NAME = ?',
      ['attendance_records', INDEX],
    );
    return { unique: Number(row.nonUnique) === 0, columns: row.columns };
  }

  beforeAll(async () => {
    app = await createAuthTestApp();
    dataSource = app.get(DataSource);
    jest.spyOn(app.get(Clock), 'now').mockImplementation(() => now);

    for (const [key, credentials] of [
      ['employee', TEST_EMPLOYEE],
      ['manager', TEST_MANAGER],
    ] as const) {
      const res = await request(app.getHttpServer())
        .post('/api/auth/login')
        .send(credentials)
        .expect(200);
      tokens[key] = bodyOf<LoginResponse>(res).token;
      userIds[key] = bodyOf<LoginResponse>(res).user.userId;
    }
  }, 60000);

  beforeEach(async () => {
    now = { date: DAY, time: '08:30:00' };
    await dataSource.manager.clear(AttendanceRecord);
  });

  afterAll(async () => {
    await app?.close();
  });

  describe('check-in', () => {
    it('answers 409 on a second check-in and keeps one row', async () => {
      const first = await send('post', PATHS.checkIn, tokens.employee);
      expect(first.status).toBe(201);

      now = { date: DAY, time: '09:15:00' };
      const second = await send('post', PATHS.checkIn, tokens.employee);

      expect(second.status).toBe(409);
      expect(messageOf(second)).toBe('You have already checked in today');
      const rows = await findRows(userIds.employee);
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({
        attendanceId: bodyOf<AttendanceRecordResponse>(first).attendanceId,
        checkInTime: '08:30:00',
      });
    });

    it('answers 409 on a check-in after the check-out of the day', async () => {
      await send('post', PATHS.checkIn, tokens.employee).expect(201);
      now = { date: DAY, time: '16:00:00' };
      await send('post', PATHS.checkOut, tokens.employee).expect(200);

      now = { date: DAY, time: '17:00:00' };
      const res = await send('post', PATHS.checkIn, tokens.employee);

      expect(res.status).toBe(409);
      expect(messageOf(res)).toBe('You have already checked in today');
      expect(await findRows(userIds.employee)).toHaveLength(1);
    });

    it('answers one 201 and one 409 to two check-ins sent at the same time', async () => {
      const answers = await Promise.all([
        send('post', PATHS.checkIn, tokens.employee),
        send('post', PATHS.checkIn, tokens.employee),
      ]);

      expect(answers.map((res) => res.status).sort()).toEqual([201, 409]);
      const conflict = answers.find((res) => res.status === 409);
      expect(conflict && messageOf(conflict)).toBe(
        'You have already checked in today',
      );
      expect(await findRows(userIds.employee)).toHaveLength(1);
    });

    it('lets another user check in on the same day', async () => {
      await send('post', PATHS.checkIn, tokens.employee).expect(201);

      const res = await send('post', PATHS.checkIn, tokens.manager);

      expect(res.status).toBe(201);
      expect(bodyOf<AttendanceRecordResponse>(res).attendanceDate).toBe(DAY);
      expect(await findRows(userIds.employee)).toHaveLength(1);
      expect(await findRows(userIds.manager)).toHaveLength(1);
    });

    it('lets the same user check in again on the next day', async () => {
      await send('post', PATHS.checkIn, tokens.employee).expect(201);
      now = { date: DAY, time: '16:00:00' };
      await send('post', PATHS.checkOut, tokens.employee).expect(200);

      now = { date: NEXT_DAY, time: '08:10:00' };
      const res = await send('post', PATHS.checkIn, tokens.employee);

      expect(res.status).toBe(201);
      expect(res.body).toMatchObject({
        attendanceDate: NEXT_DAY,
        checkInTime: '08:10:00',
        checkOutTime: null,
      });
      expect(await findRows(userIds.employee, DAY)).toHaveLength(1);
      expect(await findRows(userIds.employee, NEXT_DAY)).toHaveLength(1);

      const today = await send('get', PATHS.today, tokens.employee);
      expect(bodyOf<AttendanceRecordResponse>(today).attendanceId).toBe(
        bodyOf<AttendanceRecordResponse>(res).attendanceId,
      );
    });
  });

  describe('check-out', () => {
    it('answers 409 on a second check-out and keeps the first time', async () => {
      await send('post', PATHS.checkIn, tokens.employee).expect(201);
      now = { date: DAY, time: '16:00:00' };
      await send('post', PATHS.checkOut, tokens.employee).expect(200);

      now = { date: DAY, time: '17:30:00' };
      const res = await send('post', PATHS.checkOut, tokens.employee);

      expect(res.status).toBe(409);
      expect(messageOf(res)).toBe('You have already checked out today');
      const rows = await findRows(userIds.employee);
      expect(rows).toHaveLength(1);
      expect(rows[0].checkOutTime).toBe('16:00:00');
    });

    it('still answers 400 without a check-in', async () => {
      const res = await send('post', PATHS.checkOut, tokens.employee);

      expect(res.status).toBe(400);
      expect(messageOf(res)).toBe('You must check in before you check out');
      expect(await findRows(userIds.employee)).toHaveLength(0);
    });

    it('still answers 400 when the time is not later than the check-in', async () => {
      await send('post', PATHS.checkIn, tokens.employee).expect(201);

      const res = await send('post', PATHS.checkOut, tokens.employee);

      expect(res.status).toBe(400);
      expect(messageOf(res)).toBe(
        'The check-out time must be later than the check-in time',
      );
      const [row] = await findRows(userIds.employee);
      expect(row.checkOutTime).toBeNull();
    });
  });

  describe('database', () => {
    it('rejects a duplicate (user_id, attendance_date) insert', async () => {
      const row = {
        userId: userIds.employee,
        attendanceDate: DAY,
        checkInTime: '08:00:00',
      };
      await dataSource.manager.insert(AttendanceRecord, row);

      const error = await dataSource.manager
        .insert(AttendanceRecord, { ...row, checkInTime: '09:00:00' })
        .catch((caught: unknown) => caught);

      expect(error).toBeInstanceOf(QueryFailedError);
      const { driverError } = error as QueryFailedError<
        Error & { code: string }
      >;
      expect(driverError.code).toBe('ER_DUP_ENTRY');
      expect(await findRows(userIds.employee)).toHaveLength(1);
    });

    it('matches the entities, with no schema differences', async () => {
      const sql = await dataSource.driver.createSchemaBuilder().log();
      expect(sql.upQueries).toHaveLength(0);
    });

    it('runs, reverts and runs the unique index migration again', async () => {
      expect(await readIndex()).toEqual({
        unique: true,
        columns: 'user_id,attendance_date',
      });

      // The payroll table is newer, so it is reverted first.
      await dataSource.undoLastMigration();
      await dataSource.undoLastMigration();
      expect(await readIndex()).toEqual({
        unique: false,
        columns: 'user_id,attendance_date',
      });

      const applied = await dataSource.runMigrations();
      expect(applied.map((migration) => migration.name)).toEqual([
        'UniqueAttendancePerDay1797873657375',
        'CreatePayrollTable1798065060348',
      ]);
      expect(await readIndex()).toEqual({
        unique: true,
        columns: 'user_id,attendance_date',
      });
    });
  });
});
