import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { Clock, LocalMoment } from '../src/attendance/clock';
import { AttendanceRecord } from '../src/attendance/entities/attendance-record.entity';
import { LoginResponse } from '../src/auth/auth.types';
import { RequestStatus } from '../src/common/enums/request-status.enum';
import { Role } from '../src/common/enums/role.enum';
import {
  DashboardResponse,
  EmployeeDashboard,
  TeamDashboard,
} from '../src/dashboard/dashboard.types';
import { EmployeeResponse } from '../src/employees/employees.service';
import { Department } from '../src/employees/entities/department.entity';
import { Notification } from '../src/notifications/entities/notification.entity';
import { LeaveRequest } from '../src/requests/entities/leave-request.entity';
import { LoanRequest } from '../src/requests/entities/loan-request.entity';
import { PermissionRequest } from '../src/requests/entities/permission-request.entity';
import { RequestItem } from '../src/requests/requests.types';
import {
  createAuthTestApp,
  TEST_ADMIN,
  TEST_EMPLOYEE,
  TEST_MANAGER,
} from './utils/auth-test-app';
import { bodyOf } from './utils/response-body';

const YESTERDAY = '2026-03-09';
const TODAY = '2026-03-10';
const PASSWORD = 'Secret@123';

type RequestType = 'leave' | 'loan' | 'permission';

const BODIES: Record<RequestType, object> = {
  leave: {
    leaveType: 'Annual',
    startDate: '2026-03-15',
    endDate: '2026-03-17',
    reason: 'Family trip',
  },
  loan: { loanAmount: 1500.5, reason: 'Car repair' },
  permission: {
    permissionDate: TODAY,
    startTime: '10:00',
    endTime: '12:30',
    reason: 'Doctor visit',
  },
};

interface Session {
  token: string;
  userId: number;
}

describe('Dashboard (e2e)', () => {
  let app: INestApplication<App>;
  let dataSource: DataSource;
  let now: LocalMoment;
  // The seeded employee is in the team of the seeded manager, and the seeded
  // manager in the team of the seeded HR Admin.
  let employee: Session;
  let manager: Session;
  let admin: Session;
  // A second employee of the seeded manager's team.
  let omar: Session;
  // An employee of another team (the HR Admin's).
  let lina: Session;
  // A deactivated employee of the seeded manager's team.
  let ramiId: number;

  async function login(email: string, password: string): Promise<Session> {
    const res = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email, password })
      .expect(200);
    return {
      token: bodyOf<LoginResponse>(res).token,
      userId: bodyOf<LoginResponse>(res).user.userId,
    };
  }

  async function createEmployee(
    firstName: string,
    managerId: number,
    departmentId: number,
  ): Promise<number> {
    const res = await request(app.getHttpServer())
      .post('/api/employees')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({
        email: `${firstName.toLowerCase()}@company.com`,
        password: PASSWORD,
        firstName,
        lastName: 'Test',
        role: Role.Employee,
        position: 'Developer',
        hireDate: '2026-01-15',
        departmentId,
        managerId,
      })
      .expect(201);
    return bodyOf<EmployeeResponse>(res).userId;
  }

  const dashboard = (session?: Session) => {
    const req = request(app.getHttpServer()).get('/api/dashboard');
    return session ? req.set('Authorization', `Bearer ${session.token}`) : req;
  };

  const dashboardOf = async <T = DashboardResponse>(session: Session) =>
    bodyOf<T>(await dashboard(session).expect(200));

  async function checkIn(session: Session, date: string, time: string) {
    now = { date, time };
    await request(app.getHttpServer())
      .post('/api/attendance/check-in')
      .set('Authorization', `Bearer ${session.token}`)
      .expect(201);
  }

  async function checkOut(session: Session, date: string, time: string) {
    now = { date, time };
    await request(app.getHttpServer())
      .post('/api/attendance/check-out')
      .set('Authorization', `Bearer ${session.token}`)
      .expect(200);
  }

  const submit = async (
    session: Session,
    type: RequestType,
  ): Promise<number> => {
    const res = await request(app.getHttpServer())
      .post(`/api/requests/${type}`)
      .set('Authorization', `Bearer ${session.token}`)
      .send(BODIES[type])
      .expect(201);
    return bodyOf<RequestItem>(res).requestId;
  };

  const decide = (
    session: Session,
    type: RequestType,
    id: number,
    action: 'approve' | 'reject',
  ) =>
    request(app.getHttpServer())
      .patch(`/api/requests/${type}/${id}/${action}`)
      .set('Authorization', `Bearer ${session.token}`)
      .expect(200);

  // A deactivated employee cannot log in, so the rows are written directly.
  async function ramiRowsToday() {
    await dataSource.manager.insert(AttendanceRecord, {
      userId: ramiId,
      attendanceDate: TODAY,
      checkInTime: '08:00:00',
    });
    await dataSource.manager.insert(LeaveRequest, {
      userId: ramiId,
      leaveType: 'Annual',
      startDate: '2026-03-15',
      endDate: '2026-03-16',
      reason: 'Trip',
      requestStatus: RequestStatus.Pending,
    });
    await dataSource.manager.insert(LoanRequest, {
      userId: ramiId,
      loanAmount: '100.00',
      reason: 'Books',
      requestStatus: RequestStatus.Pending,
    });
  }

  // Today: the seeded employee is checked in, Omar checked out, Lina (other
  // team) and the seeded manager checked in, the HR Admin not checked in, and
  // Rami (deactivated) checked in. Pending: the employee has a leave and a
  // permission, Omar a loan (and an approved and a rejected loan), Lina a
  // leave, the seeded manager a leave, and Rami a leave and a loan.
  async function companyDay() {
    await checkIn(employee, TODAY, '08:00:00');
    await checkIn(omar, TODAY, '08:10:00');
    await checkOut(omar, TODAY, '12:00:00');
    await checkIn(lina, TODAY, '08:20:00');
    await checkIn(manager, TODAY, '08:30:00');
    now = { date: TODAY, time: '09:00:00' };

    await submit(employee, 'leave');
    await submit(employee, 'permission');
    await submit(omar, 'loan');
    await decide(manager, 'loan', await submit(omar, 'loan'), 'approve');
    await decide(manager, 'loan', await submit(omar, 'loan'), 'reject');
    await submit(lina, 'leave');
    await submit(manager, 'leave');
    await ramiRowsToday();
  }

  beforeAll(async () => {
    app = await createAuthTestApp();
    dataSource = app.get(DataSource);
    jest.spyOn(app.get(Clock), 'now').mockImplementation(() => now);
    employee = await login(TEST_EMPLOYEE.email, TEST_EMPLOYEE.password);
    manager = await login(TEST_MANAGER.email, TEST_MANAGER.password);
    admin = await login(TEST_ADMIN.email, TEST_ADMIN.password);

    const sales = await dataSource.manager.findOneByOrFail(Department, {
      departmentName: 'Sales',
    });
    await createEmployee('Omar', manager.userId, sales.departmentId);
    omar = await login('omar@company.com', PASSWORD);
    await createEmployee('Lina', admin.userId, sales.departmentId);
    lina = await login('lina@company.com', PASSWORD);
    ramiId = await createEmployee('Rami', manager.userId, sales.departmentId);
    await request(app.getHttpServer())
      .patch(`/api/employees/${ramiId}/deactivate`)
      .set('Authorization', `Bearer ${admin.token}`)
      .expect(200);
  }, 60000);

  beforeEach(async () => {
    now = { date: TODAY, time: '09:00:00' };
    await dataSource.manager.clear(Notification);
    await dataSource.manager.clear(AttendanceRecord);
    await dataSource.manager.clear(LeaveRequest);
    await dataSource.manager.clear(LoanRequest);
    await dataSource.manager.clear(PermissionRequest);
  });

  afterAll(async () => {
    await app?.close();
  });

  describe('access', () => {
    it('answers 401 without a token', async () => {
      expect((await dashboard()).status).toBe(401);
    });

    it('answers 401 with an invalid token', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/dashboard')
        .set('Authorization', 'Bearer not-a-token');

      expect(res.status).toBe(401);
    });
  });

  describe('Employee', () => {
    it('starts with no check-in and no requests', async () => {
      expect(await dashboardOf<EmployeeDashboard>(employee)).toEqual({
        role: Role.Employee,
        scope: 'self',
        attendance: {
          status: 'NotCheckedIn',
          checkInTime: null,
          checkOutTime: null,
          workingHours: null,
        },
        requests: { pending: 0, approved: 0, rejected: 0 },
      });
    });

    it('shows the own check-in, then the check-out with the hours', async () => {
      await checkIn(employee, TODAY, '08:00:00');

      expect(
        (await dashboardOf<EmployeeDashboard>(employee)).attendance,
      ).toEqual({
        status: 'CheckedIn',
        checkInTime: '08:00:00',
        checkOutTime: null,
        workingHours: null,
      });

      await checkOut(employee, TODAY, '15:32:00');

      expect(
        (await dashboardOf<EmployeeDashboard>(employee)).attendance,
      ).toEqual({
        status: 'CheckedOut',
        checkInTime: '08:00:00',
        checkOutTime: '15:32:00',
        workingHours: 7.53,
      });
    });

    it('counts the own requests of the three types per status', async () => {
      await submit(employee, 'leave');
      await submit(employee, 'permission');
      await decide(manager, 'loan', await submit(employee, 'loan'), 'approve');
      await decide(manager, 'leave', await submit(employee, 'leave'), 'reject');
      await decide(
        admin,
        'permission',
        await submit(employee, 'permission'),
        'reject',
      );

      expect((await dashboardOf<EmployeeDashboard>(employee)).requests).toEqual(
        {
          pending: 2,
          approved: 1,
          rejected: 2,
        },
      );
    });

    it('is not changed by the attendance and requests of other employees', async () => {
      await checkIn(omar, TODAY, '08:00:00');
      await checkOut(omar, TODAY, '12:00:00');
      await checkIn(lina, TODAY, '08:00:00');
      await checkIn(manager, TODAY, '08:00:00');
      now = { date: TODAY, time: '13:00:00' };
      await submit(omar, 'leave');
      await decide(manager, 'loan', await submit(omar, 'loan'), 'approve');
      await decide(
        admin,
        'permission',
        await submit(lina, 'permission'),
        'reject',
      );
      await submit(manager, 'leave');
      await ramiRowsToday();

      expect(await dashboardOf<EmployeeDashboard>(employee)).toEqual({
        role: Role.Employee,
        scope: 'self',
        attendance: {
          status: 'NotCheckedIn',
          checkInTime: null,
          checkOutTime: null,
          workingHours: null,
        },
        requests: { pending: 0, approved: 0, rejected: 0 },
      });
    });
  });

  describe('Manager', () => {
    it('starts with the team and nothing recorded', async () => {
      expect(await dashboardOf<TeamDashboard>(manager)).toEqual({
        role: Role.Manager,
        scope: 'team',
        // The seeded employee and Omar; not the manager, Lina or Rami.
        attendance: {
          totalEmployees: 2,
          checkedIn: 0,
          checkedOut: 0,
          notCheckedIn: 2,
        },
        requests: { pending: { total: 0, leave: 0, loan: 0, permission: 0 } },
      });
    });

    it('counts only the own active team, without the manager', async () => {
      await companyDay();

      expect(await dashboardOf<TeamDashboard>(manager)).toEqual({
        role: Role.Manager,
        scope: 'team',
        attendance: {
          totalEmployees: 2,
          checkedIn: 1,
          checkedOut: 1,
          notCheckedIn: 0,
        },
        // Not the approved and rejected loans of Omar, the leave of Lina, the
        // own leave or the requests of Rami.
        requests: { pending: { total: 3, leave: 1, loan: 1, permission: 1 } },
      });
    });

    it('counts a pending request as soon as it is submitted and stops when it is processed', async () => {
      const id = await submit(employee, 'leave');
      expect(
        (await dashboardOf<TeamDashboard>(manager)).requests.pending,
      ).toEqual({
        total: 1,
        leave: 1,
        loan: 0,
        permission: 0,
      });

      await decide(manager, 'leave', id, 'approve');

      expect(
        (await dashboardOf<TeamDashboard>(manager)).requests.pending.total,
      ).toBe(0);
    });
  });

  describe('HR Admin', () => {
    it('counts every active employee of the company', async () => {
      await companyDay();

      expect(await dashboardOf<TeamDashboard>(admin)).toEqual({
        role: Role.HRAdmin,
        scope: 'company',
        // The HR Admin, the manager, the employee, Omar and Lina; not Rami.
        attendance: {
          totalEmployees: 5,
          checkedIn: 3,
          checkedOut: 1,
          notCheckedIn: 1,
        },
        requests: { pending: { total: 5, leave: 3, loan: 1, permission: 1 } },
      });
    });

    it('does not count approved or rejected requests as pending', async () => {
      await decide(admin, 'leave', await submit(lina, 'leave'), 'approve');
      await decide(
        admin,
        'permission',
        await submit(lina, 'permission'),
        'reject',
      );
      await decide(manager, 'loan', await submit(omar, 'loan'), 'approve');

      expect(
        (await dashboardOf<TeamDashboard>(admin)).requests.pending,
      ).toEqual({
        total: 0,
        leave: 0,
        loan: 0,
        permission: 0,
      });
    });
  });

  describe('the day of the server clock', () => {
    it('does not count a check-in of yesterday today', async () => {
      await checkIn(employee, YESTERDAY, '23:59:50');
      await checkIn(omar, YESTERDAY, '08:00:00');
      await checkOut(omar, YESTERDAY, '16:00:00');

      now = { date: YESTERDAY, time: '23:59:59' };
      expect(
        (await dashboardOf<EmployeeDashboard>(employee)).attendance.status,
      ).toBe('CheckedIn');
      expect((await dashboardOf<TeamDashboard>(manager)).attendance).toEqual({
        totalEmployees: 2,
        checkedIn: 1,
        checkedOut: 1,
        notCheckedIn: 0,
      });

      now = { date: TODAY, time: '00:00:05' };
      expect(
        (await dashboardOf<EmployeeDashboard>(employee)).attendance,
      ).toEqual({
        status: 'NotCheckedIn',
        checkInTime: null,
        checkOutTime: null,
        workingHours: null,
      });
      expect((await dashboardOf<TeamDashboard>(admin)).attendance).toEqual({
        totalEmployees: 5,
        checkedIn: 0,
        checkedOut: 0,
        notCheckedIn: 5,
      });
    });

    it('counts a check-in just after midnight on the new day', async () => {
      await checkIn(employee, TODAY, '00:00:10');

      now = { date: TODAY, time: '00:00:20' };
      expect(
        (await dashboardOf<EmployeeDashboard>(employee)).attendance.status,
      ).toBe('CheckedIn');
      expect(
        (await dashboardOf<TeamDashboard>(manager)).attendance.checkedIn,
      ).toBe(1);
    });
  });
});
