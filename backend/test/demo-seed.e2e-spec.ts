import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { TeamAttendanceItem } from '../src/attendance/attendance.types';
import { Clock, LocalMoment, toLocalMoment } from '../src/attendance/clock';
import { calculateWorkingHours } from '../src/attendance/working-hours';
import { LoginResponse } from '../src/auth/auth.types';
import { TeamDashboard } from '../src/dashboard/dashboard.types';
import {
  isWorkingDay,
  shiftWorkingDays,
} from '../src/database/demo/demo-calendar';
import seedPayroll from '../src/database/seeds/02-payroll.seed';
import seedDemo, { seedDemoData } from '../src/database/seeds/03-demo.seed';
import { PendingRequestItem } from '../src/requests/requests.types';
import {
  createAuthTestApp,
  TEST_ADMIN,
  TEST_EMPLOYEE,
  TEST_MANAGER,
} from './utils/auth-test-app';
import { bodyOf } from './utils/response-body';

// Thursday 2026-12-24, 11:30 in the server's timezone.
const NOW = new Date(2026, 11, 24, 11, 30, 0);
const TODAY = toLocalMoment(NOW).date;

const TABLES = [
  'departments',
  'users',
  'employee_profiles',
  'attendance_records',
  'leave_requests',
  'loan_requests',
  'permission_requests',
  'notifications',
  'payrolls',
];

describe('Demo seed (e2e)', () => {
  let app: INestApplication<App>;
  let dataSource: DataSource;
  let now: LocalMoment;

  const countsOf = async (): Promise<Record<string, number>> => {
    const counts: Record<string, number> = {};
    for (const table of TABLES) {
      const [row] = await dataSource.query<{ count: string }[]>(
        `SELECT COUNT(*) AS count FROM ${table}`,
      );
      counts[table] = Number(row.count);
    }
    return counts;
  };

  const login = (email: string, password: string) =>
    request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email, password });

  const tokenOf = async (email: string, password: string) =>
    bodyOf<LoginResponse>(await login(email, password).expect(200)).token;

  const get = async <T>(token: string, path: string): Promise<T> =>
    bodyOf<T>(
      await request(app.getHttpServer())
        .get(path)
        .set('Authorization', `Bearer ${token}`)
        .expect(200),
    );

  beforeAll(async () => {
    app = await createAuthTestApp();
    dataSource = app.get(DataSource);
    now = toLocalMoment(NOW);
    jest.spyOn(app.get(Clock), 'now').mockImplementation(() => now);
    // The same order as the seed runner: core (createAuthTestApp), payroll,
    // demo.
    await seedPayroll(dataSource);
  }, 60000);

  afterAll(async () => {
    delete process.env.RUN_DEMO_SEED;
    await app?.close();
  });

  it('changes nothing while RUN_DEMO_SEED is not true', async () => {
    const before = await countsOf();
    delete process.env.RUN_DEMO_SEED;
    await seedDemo(dataSource);
    process.env.RUN_DEMO_SEED = 'false';
    await seedDemo(dataSource);
    expect(await countsOf()).toEqual(before);
    expect(before).toMatchObject({ users: 3, payrolls: 9, notifications: 0 });
  });

  it('adds the demo data once: a second run adds nothing', async () => {
    await seedDemoData(dataSource, NOW);
    const first = await countsOf();
    await seedDemoData(dataSource, NOW);
    expect(await countsOf()).toEqual(first);

    expect(first).toMatchObject({
      departments: 4,
      users: 17,
      employee_profiles: 17,
      leave_requests: 10,
      loan_requests: 8,
      permission_requests: 7,
      payrolls: 48,
    });
    // 16 active people, 14 days of history and part of today, minus
    // absences, leave and the free today of the three demo users.
    expect(first.attendance_records).toBeGreaterThan(190);
    expect(first.attendance_records).toBeLessThanOrEqual(16 * 14 + 13);
  });

  it('has 16 active employees, one inactive, and no duplicate emails', async () => {
    const rows = await dataSource.query<
      { status: number; total: string; emails: string }[]
    >(
      `SELECT status, COUNT(*) AS total, COUNT(DISTINCT email) AS emails
         FROM users GROUP BY status ORDER BY status`,
    );
    expect(rows.map((r) => [Number(r.status), Number(r.total)])).toEqual([
      [0, 1],
      [1, 16],
    ]);
    expect(rows.every((r) => r.total === r.emails)).toBe(true);
    const [other] = await dataSource.query<{ count: string }[]>(
      `SELECT COUNT(*) AS count FROM users
        WHERE email NOT LIKE '%@hrms.local'`,
    );
    expect(Number(other.count)).toBe(0);
  });

  it('stores only valid attendance rows', async () => {
    const rows = await dataSource.query<
      {
        user_id: number;
        attendance_date: string;
        check_in_time: string | null;
        check_out_time: string | null;
        working_hours: string | null;
        status: number;
      }[]
    >(
      `SELECT r.user_id, DATE_FORMAT(r.attendance_date, '%Y-%m-%d') AS attendance_date,
              r.check_in_time, r.check_out_time, r.working_hours, u.status
         FROM attendance_records r JOIN users u ON u.user_id = r.user_id`,
    );
    const missingCheckOut = new Set<number>();
    for (const row of rows) {
      expect(row.status).toBe(1);
      expect(isWorkingDay(row.attendance_date)).toBe(true);
      expect(row.attendance_date <= TODAY).toBe(true);
      expect(row.check_in_time).not.toBeNull();
      if (row.check_out_time === null) {
        expect(row.working_hours).toBeNull();
        if (row.attendance_date < TODAY) {
          missingCheckOut.add(row.user_id);
        }
      } else {
        expect(row.check_out_time > row.check_in_time!).toBe(true);
        expect(Number(row.working_hours)).toBe(
          calculateWorkingHours(row.check_in_time!, row.check_out_time),
        );
      }
      if (row.attendance_date === TODAY) {
        expect(row.check_in_time! < now.time).toBe(true);
        expect(row.check_out_time).toBeNull();
      }
    }
    expect(missingCheckOut.size).toBe(2);
    // Nobody works on a day of approved leave.
    const [onLeave] = await dataSource.query<{ count: string }[]>(
      `SELECT COUNT(*) AS count FROM attendance_records r
         JOIN leave_requests l ON l.user_id = r.user_id
          AND l.request_status = 'Approved'
          AND r.attendance_date BETWEEN l.start_date AND l.end_date`,
    );
    expect(Number(onLeave.count)).toBe(0);
    // The three demo users have no record today, so they can check in.
    const [demoToday] = await dataSource.query<{ count: string }[]>(
      `SELECT COUNT(*) AS count FROM attendance_records r
         JOIN users u ON u.user_id = r.user_id
        WHERE r.attendance_date = ? AND u.email IN (?, ?, ?)`,
      [TODAY, TEST_ADMIN.email, TEST_MANAGER.email, TEST_EMPLOYEE.email],
    );
    expect(Number(demoToday.count)).toBe(0);
  });

  it('records each decision by the manager of the employee or the HR Admin', async () => {
    const rows = await dataSource.query<
      {
        user_id: number;
        request_status: string;
        approved_by: number | null;
        manager_id: number;
        approver_role: string | null;
      }[]
    >(
      `SELECT r.user_id, r.request_status, r.approved_by, p.manager_id, a.role AS approver_role
         FROM (SELECT user_id, request_status, approved_by FROM leave_requests
               UNION ALL SELECT user_id, request_status, approved_by FROM loan_requests
               UNION ALL SELECT user_id, request_status, approved_by FROM permission_requests) r
         JOIN employee_profiles p ON p.user_id = r.user_id
         LEFT JOIN users a ON a.user_id = r.approved_by`,
    );
    const statuses = rows.map((r) => r.request_status);
    expect(statuses.filter((s) => s === 'Pending')).toHaveLength(10);
    expect(statuses.filter((s) => s === 'Approved')).toHaveLength(11);
    expect(statuses.filter((s) => s === 'Rejected')).toHaveLength(4);
    for (const row of rows) {
      if (row.request_status === 'Pending') {
        expect(row.approved_by).toBeNull();
      } else {
        expect(row.approved_by).not.toBe(row.user_id);
        expect(
          row.approved_by === row.manager_id ||
            row.approver_role === 'HR Admin',
        ).toBe(true);
      }
    }
    const [notified] = await dataSource.query<{ count: string }[]>(
      `SELECT COUNT(*) AS count FROM notifications WHERE notification_type = 'request'`,
    );
    expect(Number(notified.count)).toBe(15);
  });

  it('stores correct payslips for the last three months only', async () => {
    const rows = await dataSource.query<
      { month: string; total: string; paid: string; wrong_net: string }[]
    >(
      `SELECT DATE_FORMAT(salary_month, '%Y-%m') AS month, COUNT(*) AS total,
              SUM(payment_status = 'Paid') AS paid,
              SUM(net_salary <> basic_salary + bonuses - deductions) AS wrong_net
         FROM payrolls GROUP BY salary_month ORDER BY salary_month`,
    );
    expect(
      rows.map((r) => [
        r.month,
        Number(r.total),
        Number(r.paid),
        Number(r.wrong_net),
      ]),
    ).toEqual([
      ['2026-09', 16, 16, 0],
      ['2026-10', 16, 16, 0],
      ['2026-11', 16, 9, 0],
    ]);
    const [extras] = await dataSource.query<
      { bonuses: string; deductions: string; inactive: string }[]
    >(
      `SELECT SUM(p.bonuses > 0) AS bonuses, SUM(p.deductions > 0) AS deductions,
              SUM(u.status = 0) AS inactive
         FROM payrolls p JOIN users u ON u.user_id = p.user_id`,
    );
    expect(Number(extras.bonuses)).toBeGreaterThan(0);
    expect(Number(extras.deductions)).toBeGreaterThan(0);
    expect(Number(extras.inactive)).toBe(0);
  });

  it('keeps the three demo logins and locks every other account', async () => {
    for (const { email, password } of [
      TEST_ADMIN,
      TEST_MANAGER,
      TEST_EMPLOYEE,
    ]) {
      await login(email, password).expect(200);
    }
    for (const email of ['omar.khalil@hrms.local', 'tariq.zaid@hrms.local']) {
      for (const password of ['Employee-test-1', 'Password123!', '']) {
        expect((await login(email, password)).status).not.toBe(200);
      }
    }
  });

  it('shows the expected team to the demo manager and all data to the HR Admin', async () => {
    const managerToken = await tokenOf(
      TEST_MANAGER.email,
      TEST_MANAGER.password,
    );
    const adminToken = await tokenOf(TEST_ADMIN.email, TEST_ADMIN.password);
    const employeeToken = await tokenOf(
      TEST_EMPLOYEE.email,
      TEST_EMPLOYEE.password,
    );
    const yesterday = shiftWorkingDays(TODAY, -1);

    const team = await get<TeamAttendanceItem[]>(
      managerToken,
      `/api/attendance?date=${yesterday}`,
    );
    expect(team.map((item) => item.fullName).sort()).toEqual([
      'James Carter',
      'Omar Khalil',
      'Rania Odeh',
      'Sara Nasser',
      'Team Employee',
    ]);
    const managerDashboard = await get<TeamDashboard>(
      managerToken,
      '/api/dashboard',
    );
    expect(managerDashboard.attendance.totalEmployees).toBe(5);
    expect(managerDashboard.requests.pending).toEqual({
      total: 5,
      leave: 2,
      loan: 1,
      permission: 2,
    });
    expect(
      await get<PendingRequestItem[]>(managerToken, '/api/requests/pending'),
    ).toHaveLength(5);

    const adminDashboard = await get<TeamDashboard>(
      adminToken,
      '/api/dashboard',
    );
    expect(adminDashboard.attendance.totalEmployees).toBe(16);
    expect(adminDashboard.requests.pending.total).toBe(10);
    expect(
      adminDashboard.attendance.checkedIn +
        adminDashboard.attendance.checkedOut,
    ).toBeGreaterThan(8);
    expect(
      await get<PendingRequestItem[]>(adminToken, '/api/requests/pending'),
    ).toHaveLength(10);

    const unread = await get<{ count: number }>(
      employeeToken,
      '/api/notifications/unread-count',
    );
    expect(unread.count).toBeGreaterThan(0);
    const all = await get<unknown[]>(employeeToken, '/api/notifications');
    expect(all.length).toBeGreaterThan(unread.count);
  });

  it('only adds the new day when it runs again on a later day', async () => {
    const before = await countsOf();
    const snapshot = await dataSource.query<unknown[]>(
      'SELECT * FROM attendance_records ORDER BY attendance_id',
    );
    // Sunday 2026-12-27, 17:00: the next working day, after work.
    const later = new Date(2026, 11, 27, 17, 0, 0);
    await seedDemoData(dataSource, later);

    const after = await countsOf();
    expect({ ...after, attendance_records: 0 }).toEqual({
      ...before,
      attendance_records: 0,
    });
    const added = after.attendance_records - before.attendance_records;
    expect(added).toBeGreaterThan(10);
    // Today for the 13 other people, and the previous day of the three demo
    // users, which was today during the first run.
    expect(added).toBeLessThanOrEqual(16);
    expect(
      await dataSource.query<unknown[]>(
        `SELECT * FROM attendance_records WHERE attendance_id <= ? ORDER BY attendance_id`,
        [snapshot.length],
      ),
    ).toEqual(snapshot);
  });
});
