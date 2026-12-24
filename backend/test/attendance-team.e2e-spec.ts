import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { TeamAttendanceItem } from '../src/attendance/attendance.types';
import { Clock, LocalMoment } from '../src/attendance/clock';
import { AttendanceRecord } from '../src/attendance/entities/attendance-record.entity';
import { LoginResponse } from '../src/auth/auth.types';
import { Role } from '../src/common/enums/role.enum';
import { EmployeeResponse } from '../src/employees/employees.service';
import { Department } from '../src/employees/entities/department.entity';
import {
  createAuthTestApp,
  TEST_ADMIN,
  TEST_EMPLOYEE,
  TEST_MANAGER,
} from './utils/auth-test-app';
import { bodyOf, messageOf } from './utils/response-body';

const TODAY = '2026-03-10';
const YESTERDAY = '2026-03-09';
const PASSWORD = 'Secret@123';

interface Session {
  token: string;
  userId: number;
}

describe('Team attendance (e2e)', () => {
  let app: INestApplication<App>;
  let dataSource: DataSource;
  let now: LocalMoment;
  let employee: Session;
  let manager: Session;
  let admin: Session;
  // Omar is in the seeded manager's team, Lina in the HR Admin's team and
  // Rami (deactivated) in the seeded manager's team.
  let omar: Session;
  let linaId: number;
  let ramiId: number;

  async function login(email: string, password: string): Promise<Session> {
    const res = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email, password })
      .expect(200);
    const body = bodyOf<LoginResponse>(res);
    return { token: body.token, userId: body.user.userId };
  }

  async function createEmployee(
    firstName: string,
    managerId: number,
  ): Promise<number> {
    const sales = await dataSource.manager.findOneByOrFail(Department, {
      departmentName: 'Sales',
    });
    const res = await request(app.getHttpServer())
      .post('/api/employees')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({
        email: `${firstName.toLowerCase()}@company.com`,
        password: PASSWORD,
        firstName,
        lastName: 'Test',
        role: Role.Employee,
        position: 'Sales Agent',
        hireDate: '2026-01-15',
        departmentId: sales.departmentId,
        managerId,
      })
      .expect(201);
    return bodyOf<EmployeeResponse>(res).userId;
  }

  const team = (session: Session | null, query = '') => {
    const req = request(app.getHttpServer()).get(`/api/attendance${query}`);
    return session ? req.set('Authorization', `Bearer ${session.token}`) : req;
  };

  const teamOf = async (session: Session, query = '') =>
    bodyOf<TeamAttendanceItem[]>(await team(session, query).expect(200));

  async function clock(
    session: Session,
    action: 'check-in' | 'check-out',
    time: string,
  ) {
    now = { date: TODAY, time };
    await request(app.getHttpServer())
      .post(`/api/attendance/${action}`)
      .set('Authorization', `Bearer ${session.token}`)
      .expect(action === 'check-in' ? 201 : 200);
  }

  beforeAll(async () => {
    app = await createAuthTestApp();
    dataSource = app.get(DataSource);
    jest.spyOn(app.get(Clock), 'now').mockImplementation(() => now);
    employee = await login(TEST_EMPLOYEE.email, TEST_EMPLOYEE.password);
    manager = await login(TEST_MANAGER.email, TEST_MANAGER.password);
    admin = await login(TEST_ADMIN.email, TEST_ADMIN.password);
    await createEmployee('Omar', manager.userId);
    omar = await login('omar@company.com', PASSWORD);
    linaId = await createEmployee('Lina', admin.userId);
    ramiId = await createEmployee('Rami', manager.userId);
    await request(app.getHttpServer())
      .patch(`/api/employees/${ramiId}/deactivate`)
      .set('Authorization', `Bearer ${admin.token}`)
      .expect(200);
  }, 60000);

  beforeEach(async () => {
    now = { date: TODAY, time: '09:00:00' };
    await dataSource.manager.clear(AttendanceRecord);
  });

  afterAll(async () => {
    await app?.close();
  });

  describe('access', () => {
    it('answers 401 without a token', async () => {
      expect((await team(null)).status).toBe(401);
    });

    it('answers 401 with an invalid token', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/attendance')
        .set('Authorization', 'Bearer not-a-token');

      expect(res.status).toBe(401);
    });

    it('answers 403 to an Employee', async () => {
      const res = await team(employee).expect(403);

      expect(messageOf(res)).toBe(
        'Your role does not have permission to perform this action',
      );
    });
  });

  describe('Manager', () => {
    it('lists only the active team, by name, also without a record', async () => {
      await clock(employee, 'check-in', '08:00:00');

      expect(await teamOf(manager)).toEqual([
        {
          userId: omar.userId,
          fullName: 'Omar Test',
          departmentName: 'Sales',
          checkInTime: null,
          checkOutTime: null,
          workingHours: null,
          status: 'not_checked_in',
        },
        {
          userId: employee.userId,
          fullName: 'Team Employee',
          departmentName: 'Information Technology',
          checkInTime: '08:00:00',
          checkOutTime: null,
          workingHours: null,
          status: 'checked_in',
        },
      ]);
    });

    it('shows the hours calculated at check-out', async () => {
      await clock(omar, 'check-in', '08:00:00');
      await clock(omar, 'check-out', '16:30:00');

      const [row] = await teamOf(manager, `?userId=${omar.userId}`);
      expect(row).toMatchObject({
        checkInTime: '08:00:00',
        checkOutTime: '16:30:00',
        workingHours: 8.5,
        status: 'checked_out',
      });
    });

    it('answers 404 for an employee outside the team', async () => {
      for (const userId of [linaId, admin.userId, manager.userId, ramiId]) {
        const res = await team(manager, `?userId=${userId}`).expect(404);
        expect(messageOf(res)).toBe('Employee not found');
      }
    });

    it('answers 404 for an unknown user', async () => {
      await team(manager, '?userId=99999').expect(404);
    });
  });

  describe('HR Admin', () => {
    it('lists every active employee, including themselves', async () => {
      await clock(employee, 'check-in', '08:00:00');

      const rows = await teamOf(admin);
      expect(rows.map((row) => row.fullName)).toEqual([
        'Lina Test',
        'Omar Test',
        'System Admin',
        'Team Employee',
        'Team Manager',
      ]);
      expect(rows.find((row) => row.userId === employee.userId)?.status).toBe(
        'checked_in',
      );
    });

    it('opens one employee of another team', async () => {
      expect(await teamOf(admin, `?userId=${linaId}`)).toHaveLength(1);
    });

    it('answers 404 for a deactivated employee', async () => {
      await team(admin, `?userId=${ramiId}`).expect(404);
    });

    it('reads another day without mixing the records', async () => {
      await dataSource.manager.insert(AttendanceRecord, {
        userId: employee.userId,
        attendanceDate: YESTERDAY,
        checkInTime: '07:30:00',
        checkOutTime: '15:30:00',
        workingHours: 8,
      });

      const yesterday = await teamOf(
        admin,
        `?date=${YESTERDAY}&userId=${employee.userId}`,
      );
      const today = await teamOf(admin, `?userId=${employee.userId}`);
      expect(yesterday[0]).toMatchObject({
        checkInTime: '07:30:00',
        workingHours: 8,
        status: 'checked_out',
      });
      expect(today[0].status).toBe('not_checked_in');
    });
  });

  describe('validation', () => {
    it.each([
      ['?date=2026-02-30', 'date must be a valid date'],
      ['?date=10-03-2026', 'date must have the format YYYY-MM-DD'],
      ['?userId=abc', 'userId must be an integer'],
      ['?userId=0', 'userId must be a positive integer'],
    ])('answers 400 for %s', async (query, message) => {
      const res = await team(admin, query).expect(400);

      expect(messageOf(res)).toContain(message);
    });
  });
});
