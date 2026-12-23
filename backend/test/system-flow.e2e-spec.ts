import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { Clock, LocalMoment } from '../src/attendance/clock';
import { LoginResponse } from '../src/auth/auth.types';
import { Role } from '../src/common/enums/role.enum';
import { DashboardResponse } from '../src/dashboard/dashboard.types';
import { EmployeeResponse } from '../src/employees/employees.service';
import { Department } from '../src/employees/entities/department.entity';
import { NotificationItem } from '../src/notifications/notifications.types';
import { RequestItem } from '../src/requests/requests.types';
import { createAuthTestApp, TEST_ADMIN } from './utils/auth-test-app';
import { bodyOf, messageOf } from './utils/response-body';

// One working day of a new team, through the real HTTP API and the test
// database only. The steps depend on each other and run in order.
const TODAY = '2026-03-10';

const MANAGER = {
  email: 'nadia.manager@company.com',
  password: 'Manager@2026',
  firstName: 'Nadia',
  lastName: 'Saleh',
};
const EMPLOYEE = {
  email: 'khaled.employee@company.com',
  password: 'Employee@2026',
  firstName: 'Khaled',
  lastName: 'Odeh',
};

// The seed creates the HR Admin, a manager and an employee.
const SEEDED_ACTIVE_USERS = 3;

interface Session {
  token: string;
  userId: number;
}

// One entry of GET /api/requests/pending as JSON.
interface PendingEntry {
  type: string;
  id: number;
  employeeName: string;
}

describe('System flow: from a new team to a deactivated employee (e2e)', () => {
  let app: INestApplication<App>;
  let now: LocalMoment;

  let admin: Session;
  let manager: Session;
  let employee: Session;
  let departmentId: number;
  const requestIds = {} as Record<'leave' | 'loan' | 'permission', number>;

  const api = () => request(app.getHttpServer());
  const as = (session: Session) => ({
    Authorization: `Bearer ${session.token}`,
  });

  async function login(email: string, password: string): Promise<Session> {
    const res = await api()
      .post('/api/auth/login')
      .send({ email, password })
      .expect(200);
    return {
      token: bodyOf<LoginResponse>(res).token,
      userId: bodyOf<LoginResponse>(res).user.userId,
    };
  }

  const dashboardOf = async (session: Session) =>
    bodyOf<DashboardResponse>(
      await api().get('/api/dashboard').set(as(session)).expect(200),
    );

  async function expectDashboards(expected: {
    employee: object;
    manager: object;
    admin: object;
  }) {
    expect(await dashboardOf(employee)).toMatchObject(expected.employee);
    expect(await dashboardOf(manager)).toMatchObject(expected.manager);
    expect(await dashboardOf(admin)).toMatchObject(expected.admin);
  }

  const pending = (leave: number, loan: number, permission: number) => ({
    pending: { total: leave + loan + permission, leave, loan, permission },
  });

  beforeAll(async () => {
    app = await createAuthTestApp();
    jest.spyOn(app.get(Clock), 'now').mockImplementation(() => now);
    now = { date: TODAY, time: '07:30:00' };
  }, 60000);

  afterAll(async () => {
    await app?.close();
  });

  it('1. the HR Admin logs in and picks the department of the new team', async () => {
    admin = await login(TEST_ADMIN.email, TEST_ADMIN.password);

    // Departments come from the seed data; there is no API to create one.
    const res = await api().get('/api/departments').set(as(admin)).expect(200);
    const finance = bodyOf<Department[]>(res).find(
      (department) => department.departmentName === 'Finance',
    );
    expect(finance).toBeDefined();
    departmentId = finance!.departmentId;
  });

  it('2. the HR Admin adds a manager and an employee and links them', async () => {
    const managerRes = await api()
      .post('/api/employees')
      .set(as(admin))
      .send({
        ...MANAGER,
        role: Role.Manager,
        position: 'Finance Manager',
        hireDate: '2026-01-01',
        departmentId,
        managerId: admin.userId,
      })
      .expect(201);
    expect(managerRes.body).toMatchObject({ role: Role.Manager, status: true });
    expect(managerRes.body).not.toHaveProperty('password');

    // Added first under the HR Admin, then moved to the new manager's team.
    const employeeRes = await api()
      .post('/api/employees')
      .set(as(admin))
      .send({
        ...EMPLOYEE,
        role: Role.Employee,
        position: 'Accountant',
        hireDate: '2026-02-01',
        departmentId,
        managerId: admin.userId,
      })
      .expect(201);

    const linked = await api()
      .patch(
        `/api/employees/${bodyOf<EmployeeResponse>(employeeRes).userId}/assignment`,
      )
      .set(as(admin))
      .send({
        departmentId,
        managerId: bodyOf<EmployeeResponse>(managerRes).userId,
      })
      .expect(200);
    expect(linked.body).toMatchObject({
      departmentName: 'Finance',
      managerId: bodyOf<EmployeeResponse>(managerRes).userId,
      managerName: 'Nadia Saleh',
    });

    manager = await login(MANAGER.email, MANAGER.password);
    employee = await login(EMPLOYEE.email, EMPLOYEE.password);
    expect(manager.userId).toBe(bodyOf<EmployeeResponse>(managerRes).userId);
    expect(employee.userId).toBe(bodyOf<EmployeeResponse>(employeeRes).userId);
  });

  it('3. the dashboards start empty for the new team', async () => {
    await expectDashboards({
      employee: {
        role: Role.Employee,
        scope: 'self',
        attendance: {
          status: 'NotCheckedIn',
          checkInTime: null,
          workingHours: null,
        },
        requests: { pending: 0, approved: 0, rejected: 0 },
      },
      manager: {
        role: Role.Manager,
        scope: 'team',
        attendance: {
          totalEmployees: 1,
          checkedIn: 0,
          checkedOut: 0,
          notCheckedIn: 1,
        },
        requests: pending(0, 0, 0),
      },
      admin: {
        role: Role.HRAdmin,
        scope: 'company',
        attendance: {
          totalEmployees: SEEDED_ACTIVE_USERS + 2,
          checkedIn: 0,
          checkedOut: 0,
          notCheckedIn: SEEDED_ACTIVE_USERS + 2,
        },
        requests: pending(0, 0, 0),
      },
    });
  });

  it('4. the employee checks in', async () => {
    now = { date: TODAY, time: '08:00:00' };
    const res = await api()
      .post('/api/attendance/check-in')
      .set(as(employee))
      .expect(201);

    expect(res.body).toMatchObject({
      attendanceDate: TODAY,
      checkInTime: '08:00:00',
      checkOutTime: null,
      workingHours: null,
    });
    await expectDashboards({
      employee: {
        attendance: { status: 'CheckedIn', checkInTime: '08:00:00' },
      },
      manager: {
        attendance: {
          totalEmployees: 1,
          checkedIn: 1,
          checkedOut: 0,
          notCheckedIn: 0,
        },
      },
      admin: {
        attendance: {
          checkedIn: 1,
          checkedOut: 0,
          notCheckedIn: SEEDED_ACTIVE_USERS + 1,
        },
      },
    });
  });

  it('5. the employee checks out and the system calculates the working hours', async () => {
    now = { date: TODAY, time: '16:30:00' };
    const res = await api()
      .post('/api/attendance/check-out')
      .set(as(employee))
      .expect(200);

    expect(res.body).toMatchObject({
      checkInTime: '08:00:00',
      checkOutTime: '16:30:00',
      workingHours: 8.5,
    });
    const today = await api()
      .get('/api/attendance/today')
      .set(as(employee))
      .expect(200);
    expect(today.body).toMatchObject({
      checkOutTime: '16:30:00',
      workingHours: 8.5,
    });
    await expectDashboards({
      employee: {
        attendance: {
          status: 'CheckedOut',
          checkInTime: '08:00:00',
          checkOutTime: '16:30:00',
          workingHours: 8.5,
        },
      },
      manager: { attendance: { checkedIn: 0, checkedOut: 1, notCheckedIn: 0 } },
      admin: { attendance: { checkedIn: 0, checkedOut: 1 } },
    });
  });

  it('6. a second check-in on the same day is rejected (BR-06)', async () => {
    now = { date: TODAY, time: '17:00:00' };
    const res = await api()
      .post('/api/attendance/check-in')
      .set(as(employee))
      .expect(409);

    expect(messageOf(res)).toBe('You have already checked in today');
    const today = await api()
      .get('/api/attendance/today')
      .set(as(employee))
      .expect(200);
    expect(today.body).toMatchObject({
      checkInTime: '08:00:00',
      checkOutTime: '16:30:00',
    });
  });

  it('7. the employee submits a leave, a loan and a permission request', async () => {
    const bodies = {
      leave: {
        leaveType: 'Annual',
        startDate: '2026-03-20',
        endDate: '2026-03-22',
        reason: 'Family visit',
      },
      loan: { loanAmount: 2000, reason: 'Laptop' },
      permission: {
        permissionDate: '2026-03-11',
        startTime: '09:00',
        endTime: '11:00',
        reason: 'Bank appointment',
      },
    };
    for (const type of ['leave', 'loan', 'permission'] as const) {
      const res = await api()
        .post(`/api/requests/${type}`)
        .set(as(employee))
        .send({
          ...bodies[type],
          requestStatus: 'Approved',
          userId: admin.userId,
        })
        .expect(201);
      // BR-10: always Pending, whatever the body says.
      expect(res.body).toMatchObject({ type, requestStatus: 'Pending' });
      requestIds[type] = bodyOf<RequestItem>(res).requestId;
    }

    const mine = await api()
      .get('/api/requests/mine')
      .set(as(employee))
      .expect(200);
    expect(mine.body).toHaveLength(3);
    await expectDashboards({
      employee: { requests: { pending: 3, approved: 0, rejected: 0 } },
      manager: { requests: pending(1, 1, 1) },
      admin: { requests: pending(1, 1, 1) },
    });
  });

  it('8. the manager sees the three requests as pending', async () => {
    const res = await api()
      .get('/api/requests/pending')
      .set(as(manager))
      .expect(200);

    expect(res.body).toHaveLength(3);
    expect(
      bodyOf<PendingEntry[]>(res)
        .map((item: { type: string; id: number; employeeName: string }) => ({
          type: item.type,
          id: item.id,
          employeeName: item.employeeName,
        }))
        .sort((a: { type: string }, b: { type: string }) =>
          a.type.localeCompare(b.type),
        ),
    ).toEqual([
      { type: 'leave', id: requestIds.leave, employeeName: 'Khaled Odeh' },
      { type: 'loan', id: requestIds.loan, employeeName: 'Khaled Odeh' },
      {
        type: 'permission',
        id: requestIds.permission,
        employeeName: 'Khaled Odeh',
      },
    ]);
  });

  it('9. the manager approves the leave and rejects the loan', async () => {
    const approved = await api()
      .patch(`/api/requests/leave/${requestIds.leave}/approve`)
      .set(as(manager))
      .expect(200);
    expect(approved.body).toMatchObject({
      requestStatus: 'Approved',
      approvedBy: manager.userId,
    });

    const rejected = await api()
      .patch(`/api/requests/loan/${requestIds.loan}/reject`)
      .set(as(manager))
      .expect(200);
    expect(rejected.body).toMatchObject({
      requestStatus: 'Rejected',
      approvedBy: manager.userId,
    });

    // BR-11: a processed request cannot be processed again.
    await api()
      .patch(`/api/requests/leave/${requestIds.leave}/reject`)
      .set(as(manager))
      .expect(409);

    const stillPending = await api()
      .get('/api/requests/pending')
      .set(as(manager))
      .expect(200);
    expect(
      bodyOf<PendingEntry[]>(stillPending).map((item) => item.type),
    ).toEqual(['permission']);
    await expectDashboards({
      employee: { requests: { pending: 1, approved: 1, rejected: 1 } },
      manager: { requests: pending(0, 0, 1) },
      admin: { requests: pending(0, 0, 1) },
    });
  });

  it('10. the employee receives the two notifications and marks one as read', async () => {
    const list = await api()
      .get('/api/notifications')
      .set(as(employee))
      .expect(200);
    const notifications = bodyOf<NotificationItem[]>(list);
    expect(notifications).toHaveLength(2);
    expect(notifications.map((n) => n.title).sort()).toEqual([
      'Leave request approved',
      'Loan request rejected',
    ]);
    expect(notifications.every((n) => !n.isRead)).toBe(true);
    const unread = await api()
      .get('/api/notifications/unread-count')
      .set(as(employee))
      .expect(200);
    expect(unread.body).toEqual({ count: 2 });

    const leaveNotification = notifications.find(
      (n) => n.title === 'Leave request approved',
    )!;
    const read = await api()
      .patch(`/api/notifications/${leaveNotification.notificationId}/read`)
      .set(as(employee))
      .expect(200);
    expect(read.body).toMatchObject({
      notificationId: leaveNotification.notificationId,
      isRead: true,
    });

    const after = await api()
      .get('/api/notifications/unread-count')
      .set(as(employee))
      .expect(200);
    expect(after.body).toEqual({ count: 1 });
    // The manager made the decisions but receives no notification.
    const managerUnread = await api()
      .get('/api/notifications/unread-count')
      .set(as(manager))
      .expect(200);
    expect(managerUnread.body).toEqual({ count: 0 });
  });

  it('11. the HR Admin deactivates the employee, who can no longer log in (BR-01, BR-04)', async () => {
    const res = await api()
      .patch(`/api/employees/${employee.userId}/deactivate`)
      .set(as(admin))
      .expect(200);
    expect(res.body).toMatchObject({ userId: employee.userId, status: false });

    const loginRes = await api()
      .post('/api/auth/login')
      .send({ email: EMPLOYEE.email, password: EMPLOYEE.password })
      .expect(401);
    expect(messageOf(loginRes)).toBe('Invalid email or password');
    // The token issued before the deactivation stops working too.
    await api().get('/api/dashboard').set(as(employee)).expect(401);

    // The employee is kept, only inactive.
    const details = await api()
      .get(`/api/employees/${employee.userId}`)
      .set(as(admin))
      .expect(200);
    expect(details.body).toMatchObject({
      status: false,
      managerName: 'Nadia Saleh',
    });

    // An inactive employee and their pending request are no longer counted.
    expect(await dashboardOf(manager)).toMatchObject({
      attendance: {
        totalEmployees: 0,
        checkedIn: 0,
        checkedOut: 0,
        notCheckedIn: 0,
      },
      requests: pending(0, 0, 0),
    });
    expect(await dashboardOf(admin)).toMatchObject({
      attendance: { totalEmployees: SEEDED_ACTIVE_USERS + 1, checkedOut: 0 },
      requests: pending(0, 0, 0),
    });
  });
});
