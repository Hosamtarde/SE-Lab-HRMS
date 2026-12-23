import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { AttendanceRecordResponse } from '../src/attendance/attendance.types';
import { Clock, LocalMoment } from '../src/attendance/clock';
import { AttendanceRecord } from '../src/attendance/entities/attendance-record.entity';
import { LoginResponse } from '../src/auth/auth.types';
import { createAuthTestApp, TEST_EMPLOYEE } from './utils/auth-test-app';
import { bodyOf, messageOf } from './utils/response-body';

const PATHS = {
  checkIn: '/api/attendance/check-in',
  checkOut: '/api/attendance/check-out',
  today: '/api/attendance/today',
};
const DAY = '2026-03-10';

describe('Attendance: working hours on check-out (e2e)', () => {
  let app: INestApplication<App>;
  let dataSource: DataSource;
  // The server clock is fixed to this moment in every test.
  let now: LocalMoment;
  let token = '';
  let userId = 0;

  const send = (method: 'get' | 'post', path: string) =>
    request(app.getHttpServer())
      [method](path)
      .set('Authorization', `Bearer ${token}`);

  // The value as MySQL stores it, read without the entity.
  async function storedHours(): Promise<{ text: string | null; type: string }> {
    const [row] = await dataSource.query<{ text: string | null }[]>(
      'SELECT working_hours AS text FROM attendance_records WHERE user_id = ? AND attendance_date = ?',
      [userId, DAY],
    );
    const [column] = await dataSource.query<{ type: string }[]>(
      'SELECT COLUMN_TYPE AS type FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?',
      ['attendance_records', 'working_hours'],
    );
    return { text: row.text, type: column.type };
  }

  async function checkInAt(time: string) {
    now = { date: DAY, time };
    await send('post', PATHS.checkIn).expect(201);
  }

  beforeAll(async () => {
    app = await createAuthTestApp();
    dataSource = app.get(DataSource);
    jest.spyOn(app.get(Clock), 'now').mockImplementation(() => now);

    const res = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send(TEST_EMPLOYEE)
      .expect(200);
    token = bodyOf<LoginResponse>(res).token;
    userId = bodyOf<LoginResponse>(res).user.userId;
  }, 60000);

  beforeEach(async () => {
    now = { date: DAY, time: '08:00:00' };
    await dataSource.manager.clear(AttendanceRecord);
  });

  afterAll(async () => {
    await app?.close();
  });

  it('has null hours in today before the check-in and before the check-out', async () => {
    const empty = await send('get', PATHS.today);
    expect(empty.status).toBe(200);
    expect(bodyOf<AttendanceRecordResponse>(empty).workingHours).toBeNull();

    await checkInAt('08:00:00');
    now = { date: DAY, time: '12:00:00' };
    const checkedIn = await send('get', PATHS.today);

    expect(checkedIn.status).toBe(200);
    expect(checkedIn.body).toMatchObject({
      checkInTime: '08:00:00',
      checkOutTime: null,
      workingHours: null,
    });
    expect((await storedHours()).text).toBeNull();
  });

  it('calculates 7.5 hours from 08:00 to 15:30 and returns them as a number', async () => {
    await checkInAt('08:00:00');

    now = { date: DAY, time: '15:30:00' };
    const res = await send('post', PATHS.checkOut);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      checkInTime: '08:00:00',
      checkOutTime: '15:30:00',
      workingHours: 7.5,
    });
    expect(typeof bodyOf<AttendanceRecordResponse>(res).workingHours).toBe(
      'number',
    );
    // The JSON has a number, not the "7.50" string of the driver.
    expect(res.text).toContain('"workingHours":7.5');
  });

  it('returns the same hours in today after the check-out', async () => {
    await checkInAt('08:00:00');
    now = { date: DAY, time: '15:30:00' };
    const checkOut = await send('post', PATHS.checkOut).expect(200);

    now = { date: DAY, time: '18:00:00' };
    const res = await send('get', PATHS.today);

    expect(res.status).toBe(200);
    expect(bodyOf<AttendanceRecordResponse>(res).workingHours).toBe(7.5);
    expect(bodyOf<AttendanceRecordResponse>(res).workingHours).toBe(
      bodyOf<AttendanceRecordResponse>(checkOut).workingHours,
    );
    expect(typeof bodyOf<AttendanceRecordResponse>(res).workingHours).toBe(
      'number',
    );
  });

  it('stores the hours in the database in the same write as the check-out time', async () => {
    await checkInAt('08:00:00');
    now = { date: DAY, time: '15:30:00' };
    await send('post', PATHS.checkOut).expect(200);

    expect(await storedHours()).toEqual({ text: '7.50', type: 'decimal(5,2)' });
    const [row] = await dataSource.manager.find(AttendanceRecord, {
      where: { userId, attendanceDate: DAY },
    });
    expect(row).toMatchObject({ checkOutTime: '15:30:00', workingHours: 7.5 });
  });

  it('rounds the stored hours to 2 decimals', async () => {
    await checkInAt('08:00:00');
    now = { date: DAY, time: '15:32:00' };

    const res = await send('post', PATHS.checkOut);

    expect(res.status).toBe(200);
    expect(bodyOf<AttendanceRecordResponse>(res).workingHours).toBe(7.53);
    expect((await storedHours()).text).toBe('7.53');
  });

  it('ignores working hours sent in the body of check-in and check-out', async () => {
    now = { date: DAY, time: '08:00:00' };
    const checkIn = await request(app.getHttpServer())
      .post(PATHS.checkIn)
      .set('Authorization', `Bearer ${token}`)
      .send({ workingHours: 12 });
    expect(checkIn.status).toBe(201);
    expect(bodyOf<AttendanceRecordResponse>(checkIn).workingHours).toBeNull();
    expect((await storedHours()).text).toBeNull();

    now = { date: DAY, time: '15:30:00' };
    const checkOut = await request(app.getHttpServer())
      .post(PATHS.checkOut)
      .set('Authorization', `Bearer ${token}`)
      .send({ workingHours: 99.99, working_hours: 99.99 });

    expect(checkOut.status).toBe(200);
    expect(bodyOf<AttendanceRecordResponse>(checkOut).workingHours).toBe(7.5);
    expect((await storedHours()).text).toBe('7.50');
  });

  it('keeps the first hours when a second check-out answers 409', async () => {
    await checkInAt('08:00:00');
    now = { date: DAY, time: '15:30:00' };
    await send('post', PATHS.checkOut).expect(200);

    now = { date: DAY, time: '17:00:00' };
    const res = await send('post', PATHS.checkOut);

    expect(res.status).toBe(409);
    expect(messageOf(res)).toBe('You have already checked out today');
    expect((await storedHours()).text).toBe('7.50');
  });

  it('stores no hours when the check-out is not later than the check-in', async () => {
    await checkInAt('08:00:00');

    const res = await send('post', PATHS.checkOut);

    expect(res.status).toBe(400);
    expect(messageOf(res)).toBe(
      'The check-out time must be later than the check-in time',
    );
    expect((await storedHours()).text).toBeNull();
  });

  it('stores no hours when there is no check-in', async () => {
    const res = await send('post', PATHS.checkOut);

    expect(res.status).toBe(400);
    expect(messageOf(res)).toBe('You must check in before you check out');
    expect(await dataSource.manager.count(AttendanceRecord)).toBe(0);
  });
});
