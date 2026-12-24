import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { Clock, LocalMoment } from '../src/attendance/clock';
import { LoginResponse } from '../src/auth/auth.types';
import { Role } from '../src/common/enums/role.enum';
import { EmployeeResponse } from '../src/employees/employees.service';
import { Department } from '../src/employees/entities/department.entity';
import { Notification } from '../src/notifications/entities/notification.entity';
import { Payroll } from '../src/payroll/entities/payroll.entity';
import { hasRequiredRole } from '../src/auth/role-hierarchy';
import { RequestItem } from '../src/requests/requests.types';
import {
  createAuthTestApp,
  TEST_ADMIN,
  TEST_EMPLOYEE,
  TEST_MANAGER,
} from './utils/auth-test-app';
import { discoverRoutes, PUBLIC_ROUTES } from './utils/controller-routes';
import { bodyOf, messageOf } from './utils/response-body';

const TODAY = '2026-03-10';
const PASSWORD = 'Secret@123';
const FORBIDDEN = 'Your role does not have permission to perform this action';

type Caller = Role | 'no token';
const CALLERS: Caller[] = [
  'no token',
  Role.Employee,
  Role.Manager,
  Role.HRAdmin,
];

type Method = 'get' | 'post' | 'patch';
type RequestType = 'leave' | 'loan' | 'permission';

const REQUEST_BODIES: Record<RequestType, object> = {
  leave: {
    leaveType: 'Annual',
    startDate: '2026-03-15',
    endDate: '2026-03-17',
    reason: 'Trip',
  },
  loan: { loanAmount: 250, reason: 'Books' },
  permission: {
    permissionDate: TODAY,
    startTime: '10:00',
    endTime: '11:00',
    reason: 'Doctor',
  },
};

// What one call sends. prepare runs right before the call, so every allowed
// call gets data on which it succeeds (a fresh request to approve, an unread
// notification of the caller, ...). A forbidden call gets the same data, so
// its 403 comes from the role and not from the data.
interface Call {
  path: string;
  body?: object;
}

interface Endpoint {
  // "METHOD /api/path" exactly as the controllers declare it.
  route: string;
  // The lowest role allowed; higher roles are allowed too (BR-02).
  minRole: Role;
  // The status of an allowed call.
  status: 200 | 201;
  prepare: (caller: Caller) => Promise<Call> | Call;
}

interface Session {
  token: string;
  userId: number;
}

describe('RBAC matrix of every endpoint (e2e)', () => {
  let app: INestApplication<App>;
  let dataSource: DataSource;
  let now: LocalMoment;
  const sessions = {} as Record<Role, Session>;
  let departmentId: number;
  let emailCounter = 0;
  let payslipCounter = 0;

  async function login(credentials: {
    email: string;
    password: string;
  }): Promise<Session> {
    const res = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send(credentials)
      .expect(200);
    return {
      token: bodyOf<LoginResponse>(res).token,
      userId: bodyOf<LoginResponse>(res).user.userId,
    };
  }

  const nextEmail = () => `matrix${++emailCounter}@company.com`;

  const newEmployeeBody = () => ({
    email: nextEmail(),
    password: PASSWORD,
    firstName: 'Matrix',
    lastName: 'User',
    role: Role.Employee,
    position: 'Developer',
    hireDate: '2026-01-15',
    departmentId,
    managerId: sessions[Role.Manager].userId,
  });

  async function createEmployee(): Promise<number> {
    const res = await request(app.getHttpServer())
      .post('/api/employees')
      .set('Authorization', `Bearer ${sessions[Role.HRAdmin].token}`)
      .send(newEmployeeBody())
      .expect(201);
    return bodyOf<EmployeeResponse>(res).userId;
  }

  // A Pending request of the seeded employee, whom both the seeded manager and
  // the HR Admin may process.
  async function pendingRequestOfEmployee(type: RequestType): Promise<number> {
    const res = await request(app.getHttpServer())
      .post(`/api/requests/${type}`)
      .set('Authorization', `Bearer ${sessions[Role.Employee].token}`)
      .send(REQUEST_BODIES[type])
      .expect(201);
    return bodyOf<RequestItem>(res).requestId;
  }

  // An unread notification of the caller. Notifications are created only by
  // the system, so the row is written directly.
  async function notificationOf(caller: Caller): Promise<number> {
    const userId =
      sessions[caller === 'no token' ? Role.Employee : caller].userId;
    const { identifiers } = await dataSource.manager.insert(Notification, {
      userId,
      title: 'Loan request approved',
      message: 'Your loan request was approved.',
      notificationType: 'request',
      isRead: false,
    });
    return identifiers[0].notificationId as number;
  }

  // An Unpaid payslip of the caller (the seeded employee for no token), each
  // in a month of its own (BR-16).
  async function payslipOf(caller: Caller): Promise<number> {
    payslipCounter += 1;
    const year = 2000 + Math.floor(payslipCounter / 12);
    const month = String((payslipCounter % 12) + 1).padStart(2, '0');
    const { identifiers } = await dataSource.manager.insert(Payroll, {
      userId: sessions[caller === 'no token' ? Role.Employee : caller].userId,
      salaryMonth: `${year}-${month}-01`,
      basicSalary: 1000,
      bonuses: 0,
      deductions: 0,
      netSalary: 1000,
    });
    return identifiers[0].payrollId as number;
  }

  const seededEmployeeId = () => sessions[Role.Employee].userId;

  const decideEndpoints = (action: 'approve' | 'reject'): Endpoint[] =>
    (['leave', 'loan', 'permission'] as const).map((type) => ({
      route: `PATCH /api/requests/:type/:id/${action}`,
      minRole: Role.Manager,
      status: 200,
      prepare: async () => ({
        path: `/api/requests/${type}/${await pendingRequestOfEmployee(type)}/${action}`,
      }),
    }));

  // Ordered so that each allowed call can succeed: check-in before check-out.
  const ENDPOINTS: Endpoint[] = [
    // Attendance: every role records its own attendance.
    {
      route: 'GET /api/attendance/today',
      minRole: Role.Employee,
      status: 200,
      prepare: () => ({ path: '/api/attendance/today' }),
    },
    {
      route: 'POST /api/attendance/check-in',
      minRole: Role.Employee,
      status: 201,
      prepare: () => {
        now = { date: TODAY, time: '08:00:00' };
        return { path: '/api/attendance/check-in' };
      },
    },
    {
      route: 'POST /api/attendance/check-out',
      minRole: Role.Employee,
      status: 200,
      prepare: () => {
        now = { date: TODAY, time: '16:00:00' };
        return { path: '/api/attendance/check-out' };
      },
    },
    // Team attendance: a Manager sees the team, the HR Admin everyone (BR-14).
    {
      route: 'GET /api/attendance',
      minRole: Role.Manager,
      status: 200,
      prepare: () => ({ path: `/api/attendance?date=${TODAY}` }),
    },
    // Dashboard: every role, scoped by the role (BR-13).
    {
      route: 'GET /api/dashboard',
      minRole: Role.Employee,
      status: 200,
      prepare: () => ({ path: '/api/dashboard' }),
    },
    // Departments and employees: HR Admin only (BR-03).
    {
      route: 'GET /api/departments',
      minRole: Role.HRAdmin,
      status: 200,
      prepare: () => ({ path: '/api/departments' }),
    },
    {
      route: 'POST /api/employees',
      minRole: Role.HRAdmin,
      status: 201,
      prepare: () => ({ path: '/api/employees', body: newEmployeeBody() }),
    },
    {
      route: 'GET /api/employees',
      minRole: Role.HRAdmin,
      status: 200,
      prepare: () => ({ path: '/api/employees' }),
    },
    {
      route: 'GET /api/employees/managers',
      minRole: Role.HRAdmin,
      status: 200,
      prepare: () => ({ path: '/api/employees/managers' }),
    },
    {
      route: 'GET /api/employees/:id',
      minRole: Role.HRAdmin,
      status: 200,
      prepare: () => ({ path: `/api/employees/${seededEmployeeId()}` }),
    },
    {
      route: 'PATCH /api/employees/:id',
      minRole: Role.HRAdmin,
      status: 200,
      prepare: () => ({
        path: `/api/employees/${seededEmployeeId()}`,
        body: { position: 'Senior Developer' },
      }),
    },
    {
      route: 'PATCH /api/employees/:id/assignment',
      minRole: Role.HRAdmin,
      status: 200,
      prepare: () => ({
        path: `/api/employees/${seededEmployeeId()}/assignment`,
        body: { departmentId, managerId: sessions[Role.Manager].userId },
      }),
    },
    {
      route: 'PATCH /api/employees/:id/deactivate',
      minRole: Role.HRAdmin,
      status: 200,
      prepare: async () => ({
        path: `/api/employees/${await createEmployee()}/deactivate`,
      }),
    },
    // Requests: every role submits its own; a Manager processes (BR-11).
    ...(['leave', 'loan', 'permission'] as const).map((type): Endpoint => ({
      route: `POST /api/requests/${type}`,
      minRole: Role.Employee,
      status: 201,
      prepare: () => ({
        path: `/api/requests/${type}`,
        body: REQUEST_BODIES[type],
      }),
    })),
    {
      route: 'GET /api/requests/mine',
      minRole: Role.Employee,
      status: 200,
      prepare: () => ({ path: '/api/requests/mine' }),
    },
    {
      route: 'GET /api/requests/pending',
      minRole: Role.Manager,
      status: 200,
      prepare: () => ({ path: '/api/requests/pending' }),
    },
    ...decideEndpoints('approve'),
    ...decideEndpoints('reject'),
    // Payroll: the HR Admin manages; every role reads its own (BR-18).
    {
      route: 'POST /api/payroll',
      minRole: Role.HRAdmin,
      status: 201,
      prepare: async () => ({
        path: '/api/payroll',
        body: {
          userId: await createEmployee(),
          salaryMonth: '2026-11',
          basicSalary: 3000,
        },
      }),
    },
    {
      route: 'GET /api/payroll',
      minRole: Role.HRAdmin,
      status: 200,
      prepare: () => ({ path: '/api/payroll' }),
    },
    {
      route: 'GET /api/payroll/runs',
      minRole: Role.HRAdmin,
      status: 200,
      prepare: () => ({ path: '/api/payroll/runs' }),
    },
    {
      route: 'GET /api/payroll/me',
      minRole: Role.Employee,
      status: 200,
      prepare: () => ({ path: '/api/payroll/me' }),
    },
    {
      route: 'GET /api/payroll/:id',
      minRole: Role.Employee,
      status: 200,
      prepare: async (caller) => ({
        path: `/api/payroll/${await payslipOf(caller)}`,
      }),
    },
    {
      route: 'PATCH /api/payroll/:id',
      minRole: Role.HRAdmin,
      status: 200,
      prepare: async () => ({
        path: `/api/payroll/${await payslipOf(Role.Employee)}`,
        body: { bonuses: 50 },
      }),
    },
    {
      route: 'PATCH /api/payroll/:id/pay',
      minRole: Role.HRAdmin,
      status: 200,
      prepare: async () => ({
        path: `/api/payroll/${await payslipOf(Role.Employee)}/pay`,
      }),
    },
    // Notifications: every role reads its own.
    {
      route: 'GET /api/notifications',
      minRole: Role.Employee,
      status: 200,
      prepare: () => ({ path: '/api/notifications' }),
    },
    {
      route: 'GET /api/notifications/unread-count',
      minRole: Role.Employee,
      status: 200,
      prepare: () => ({ path: '/api/notifications/unread-count' }),
    },
    {
      route: 'PATCH /api/notifications/:id/read',
      minRole: Role.Employee,
      status: 200,
      prepare: async (caller) => ({
        path: `/api/notifications/${await notificationOf(caller)}/read`,
      }),
    },
  ];

  const methodOf = (route: string) =>
    route.split(' ')[0].toLowerCase() as Method;

  function expectedStatus(endpoint: Endpoint, caller: Caller): number {
    if (caller === 'no token') return 401;
    return hasRequiredRole(caller, endpoint.minRole) ? endpoint.status : 403;
  }

  beforeAll(async () => {
    app = await createAuthTestApp();
    dataSource = app.get(DataSource);
    jest.spyOn(app.get(Clock), 'now').mockImplementation(() => now);
    now = { date: TODAY, time: '07:00:00' };
    sessions[Role.Employee] = await login(TEST_EMPLOYEE);
    sessions[Role.Manager] = await login(TEST_MANAGER);
    sessions[Role.HRAdmin] = await login(TEST_ADMIN);
    departmentId = (
      await dataSource.manager.findOneByOrFail(Department, {
        departmentName: 'Finance',
      })
    ).departmentId;
  }, 60000);

  afterAll(async () => {
    await app?.close();
  });

  it('covers every route of the controllers, and only those', () => {
    const covered = [
      ...new Set([...ENDPOINTS.map((e) => e.route), ...PUBLIC_ROUTES]),
    ].sort();

    expect(covered).toEqual(discoverRoutes(app));
  });

  it.each([
    ['GET /api/health', undefined, 200],
    ['POST /api/auth/login', TEST_EMPLOYEE, 200],
  ] as const)('%s needs no token', async (route, body, status) => {
    const [, path] = route.split(' ');
    const res = await request(app.getHttpServer())
      [methodOf(route)](path)
      .send(body);

    expect(res.status).toBe(status);
  });

  describe.each(
    ENDPOINTS.map(
      (endpoint) =>
        [`${endpoint.route} (${endpoint.minRole}+)`, endpoint] as const,
    ),
  )('%s', (_, endpoint) => {
    it.each(CALLERS)('%s', async (caller) => {
      const { path, body } = await endpoint.prepare(caller);
      const req = request(app.getHttpServer())[methodOf(endpoint.route)](path);
      if (caller !== 'no token') {
        req.set('Authorization', `Bearer ${sessions[caller].token}`);
      }

      const res = await req.send(body);

      const expected = expectedStatus(endpoint, caller);
      expect({ status: res.status, body: res.body as unknown }).toMatchObject({
        status: expected,
      });
      if (expected === 403) {
        expect(messageOf(res)).toBe(FORBIDDEN);
      }
    });
  });

  it('rejects an invalid token on every protected route with 401', async () => {
    for (const endpoint of ENDPOINTS) {
      const { path } = await endpoint.prepare(Role.HRAdmin);
      const res = await request(app.getHttpServer())
        [methodOf(endpoint.route)](path)
        .set('Authorization', 'Bearer not-a-valid-token');

      expect({ route: endpoint.route, status: res.status }).toEqual({
        route: endpoint.route,
        status: 401,
      });
    }
  });
});
