import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { Clock, LocalMoment } from '../src/attendance/clock';
import { LoginResponse } from '../src/auth/auth.types';
import { Role } from '../src/common/enums/role.enum';
import { Department } from '../src/employees/entities/department.entity';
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
import { bodyOf, messageOf } from './utils/response-body';

const TODAY = '2026-03-10';
const PENDING_PATH = '/api/requests/pending';
const PASSWORD = 'Secret@123';
const UNKNOWN_ID = 999999;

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

const TABLES: Record<RequestType, { table: string; idColumn: string }> = {
  leave: { table: 'leave_requests', idColumn: 'leave_request_id' },
  loan: { table: 'loan_requests', idColumn: 'loan_id' },
  permission: { table: 'permission_requests', idColumn: 'permission_id' },
};

const TYPES = Object.keys(BODIES) as RequestType[];

interface Session {
  token: string;
  userId: number;
}

interface PendingEntry {
  type: RequestType;
  id: number;
  employeeId: number;
  employeeName: string;
}

// The stored columns of a request, read without the entity.
interface StoredRow {
  user_id: number;
  request_status: string;
  approved_by: number | null;
}

describe('Requests: approve and reject (e2e)', () => {
  let app: INestApplication<App>;
  let dataSource: DataSource;
  let now: LocalMoment;
  // The seeded accounts: the employee is in the team of the seeded manager,
  // the manager is in the team of the HR Admin.
  let employee: Session;
  let manager: Session;
  let admin: Session;
  // A second team: Lina is managed by Omar.
  let omar: Session;
  let lina: Session;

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

  async function createAccount(
    email: string,
    firstName: string,
    role: Role,
    managerId: number,
    departmentId: number,
  ): Promise<Session> {
    await request(app.getHttpServer())
      .post('/api/employees')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({
        email,
        password: PASSWORD,
        firstName,
        lastName: 'Khalil',
        role,
        position: 'Sales',
        hireDate: '2026-01-15',
        departmentId,
        managerId,
      })
      .expect(201);
    return login(email, PASSWORD);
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

  const pending = (session?: Session) => {
    const req = request(app.getHttpServer()).get(PENDING_PATH);
    return session ? req.set('Authorization', `Bearer ${session.token}`) : req;
  };

  const decide = (
    session: Session | undefined,
    type: string,
    id: number | string,
    action: 'approve' | 'reject',
  ) => {
    const req = request(app.getHttpServer()).patch(
      `/api/requests/${type}/${id}/${action}`,
    );
    return session ? req.set('Authorization', `Bearer ${session.token}`) : req;
  };

  async function storedRow(type: RequestType, id: number) {
    const { table, idColumn } = TABLES[type];
    const [row] = await dataSource.query<StoredRow[]>(
      `SELECT user_id, request_status, approved_by FROM ${table} WHERE ${idColumn} = ?`,
      [id],
    );
    return row;
  }

  const keys = (entries: PendingEntry[]) =>
    entries.map((entry) => `${entry.type} ${entry.id}`);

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
    omar = await createAccount(
      'omar@company.com',
      'Omar',
      Role.Manager,
      admin.userId,
      sales.departmentId,
    );
    lina = await createAccount(
      'lina@company.com',
      'Lina',
      Role.Employee,
      omar.userId,
      sales.departmentId,
    );
  }, 60000);

  beforeEach(async () => {
    now = { date: TODAY, time: '09:00:00' };
    await dataSource.manager.clear(LeaveRequest);
    await dataSource.manager.clear(LoanRequest);
    await dataSource.manager.clear(PermissionRequest);
  });

  afterAll(async () => {
    await app?.close();
  });

  describe('access', () => {
    const routes: [string, (session?: Session) => request.Test][] = [
      ['GET /api/requests/pending', (session) => pending(session)],
      ['PATCH approve', (session) => decide(session, 'leave', 1, 'approve')],
      ['PATCH reject', (session) => decide(session, 'leave', 1, 'reject')],
    ];

    it.each(routes)('%s answers 401 without a token', async (_, send) => {
      expect((await send()).status).toBe(401);
    });

    it.each(routes)('%s answers 403 for an Employee', async (_, send) => {
      expect((await send(employee)).status).toBe(403);
    });

    it('does not let an Employee process a request, even with a valid id', async () => {
      const id = await submit(lina, 'leave');

      const res = await decide(employee, 'leave', id, 'approve');

      expect(res.status).toBe(403);
      expect((await storedRow('leave', id)).request_status).toBe('Pending');
    });
  });

  describe('GET /api/requests/pending', () => {
    it('returns an empty list when nothing is Pending', async () => {
      const res = await pending(manager);

      expect(res.status).toBe(200);
      expect(res.body).toEqual([]);
    });

    it('shows a Manager only the Pending requests of his or her team', async () => {
      const teamLeave = await submit(employee, 'leave');
      const teamLoan = await submit(employee, 'loan');
      await submit(lina, 'loan');
      await submit(manager, 'permission');

      const res = await pending(manager);

      expect(res.status).toBe(200);
      expect(keys(bodyOf<PendingEntry[]>(res))).toEqual([
        `loan ${teamLoan}`,
        `leave ${teamLeave}`,
      ]);
      for (const entry of res.body as PendingEntry[]) {
        expect(entry.employeeId).toBe(employee.userId);
        expect(entry.employeeName).toBe('Team Employee');
      }
    });

    it('shows the other Manager only his or her own team', async () => {
      await submit(employee, 'leave');
      const linaLoan = await submit(lina, 'loan');

      const res = await pending(omar);

      expect(keys(bodyOf<PendingEntry[]>(res))).toEqual([`loan ${linaLoan}`]);
      expect(bodyOf<PendingEntry[]>(res)[0].employeeName).toBe('Lina Khalil');
    });

    it('shows the HR Admin the requests of every employee except his or her own', async () => {
      const employeeLeave = await submit(employee, 'leave');
      const linaLoan = await submit(lina, 'loan');
      const managerPermission = await submit(manager, 'permission');
      await submit(admin, 'loan');

      const res = await pending(admin);

      expect(res.status).toBe(200);
      expect(keys(bodyOf<PendingEntry[]>(res)).sort()).toEqual(
        [
          `leave ${employeeLeave}`,
          `loan ${linaLoan}`,
          `permission ${managerPermission}`,
        ].sort(),
      );
    });

    it('returns each type with its own details, newest first', async () => {
      const leaveId = await submit(employee, 'leave');
      const loanId = await submit(employee, 'loan');
      const permissionId = await submit(employee, 'permission');

      const res = await pending(manager);

      expect(res.body).toEqual([
        {
          type: 'permission',
          id: permissionId,
          employeeId: employee.userId,
          employeeName: 'Team Employee',
          createdAt: expect.any(String) as string,
          details: {
            permissionDate: TODAY,
            startTime: '10:00:00',
            endTime: '12:30:00',
            reason: 'Doctor visit',
          },
        },
        {
          type: 'loan',
          id: loanId,
          employeeId: employee.userId,
          employeeName: 'Team Employee',
          createdAt: expect.any(String) as string,
          details: { loanAmount: 1500.5, reason: 'Car repair' },
        },
        {
          type: 'leave',
          id: leaveId,
          employeeId: employee.userId,
          employeeName: 'Team Employee',
          createdAt: expect.any(String) as string,
          details: {
            leaveType: 'Annual',
            startDate: '2026-03-15',
            endDate: '2026-03-17',
            reason: 'Family trip',
          },
        },
      ]);
    });

    it('no longer lists a processed request', async () => {
      const approved = await submit(employee, 'leave');
      const rejected = await submit(employee, 'loan');
      const open = await submit(employee, 'permission');
      await decide(manager, 'leave', approved, 'approve').expect(200);
      await decide(manager, 'loan', rejected, 'reject').expect(200);

      const res = await pending(manager);

      expect(keys(bodyOf<PendingEntry[]>(res))).toEqual([`permission ${open}`]);
    });
  });

  describe.each(TYPES)('PATCH /api/requests/%s/:id', (type) => {
    it('approve sets Approved and the approver', async () => {
      const id = await submit(employee, type);

      const res = await decide(manager, type, id, 'approve');

      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({
        requestId: id,
        type,
        requestStatus: 'Approved',
        approvedBy: manager.userId,
      });
      expect(await storedRow(type, id)).toEqual({
        user_id: employee.userId,
        request_status: 'Approved',
        approved_by: manager.userId,
      });
    });

    it('reject sets Rejected and the approver', async () => {
      const id = await submit(employee, type);

      const res = await decide(manager, type, id, 'reject');

      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({
        requestId: id,
        type,
        requestStatus: 'Rejected',
        approvedBy: manager.userId,
      });
      expect(await storedRow(type, id)).toEqual({
        user_id: employee.userId,
        request_status: 'Rejected',
        approved_by: manager.userId,
      });
    });

    it('lets the HR Admin process a request of any team', async () => {
      const id = await submit(lina, type);

      const res = await decide(admin, type, id, 'approve');

      expect(res.status).toBe(200);
      expect(await storedRow(type, id)).toMatchObject({
        request_status: 'Approved',
        approved_by: admin.userId,
      });
    });

    it.each([
      ['approve', 'reject'],
      ['approve', 'approve'],
      ['reject', 'approve'],
    ] as const)(
      'answers 409 to %s then %s, and keeps the first decision',
      async (first, second) => {
        const id = await submit(employee, type);
        await decide(manager, type, id, first).expect(200);

        const res = await decide(admin, type, id, second);

        expect(res.status).toBe(409);
        expect(messageOf(res)).toBe('This request has already been processed');
        expect(await storedRow(type, id)).toMatchObject({
          request_status: first === 'approve' ? 'Approved' : 'Rejected',
          approved_by: manager.userId,
        });
      },
    );

    it("answers 404 to a Manager for another team's request and changes nothing", async () => {
      const id = await submit(lina, type);

      const res = await decide(manager, type, id, 'approve');

      expect(res.status).toBe(404);
      expect(await storedRow(type, id)).toMatchObject({
        request_status: 'Pending',
        approved_by: null,
      });
    });

    it('answers 404 for an unknown id', async () => {
      const res = await decide(admin, type, UNKNOWN_ID, 'reject');

      expect(res.status).toBe(404);
    });

    it('answers 403 when the user processes his or her own request', async () => {
      // The seeded HR Admin is his or her own manager.
      const id = await submit(admin, type);

      const res = await decide(admin, type, id, 'approve');

      expect(res.status).toBe(403);
      expect(await storedRow(type, id)).toMatchObject({
        request_status: 'Pending',
      });
    });
  });

  describe('invalid parameters', () => {
    it.each(['approve', 'reject'] as const)(
      'answers 400 to %s with an unknown type',
      async (action) => {
        const res = await decide(manager, 'vacation', 1, action);

        expect(res.status).toBe(400);
        expect(messageOf(res)).toBe(
          'type must be one of: leave, loan, permission',
        );
      },
    );

    it.each(['abc', '1.5'])('answers 400 for the id %s', async (id) => {
      const res = await decide(manager, 'leave', id, 'approve');

      expect(res.status).toBe(400);
    });
  });

  describe('existing routes', () => {
    it('shows the new status to the employee in GET /api/requests/mine', async () => {
      const id = await submit(employee, 'loan');
      await decide(manager, 'loan', id, 'reject').expect(200);

      const res = await request(app.getHttpServer())
        .get('/api/requests/mine')
        .set('Authorization', `Bearer ${employee.token}`)
        .expect(200);

      expect(res.body).toEqual([
        expect.objectContaining({
          type: 'loan',
          requestId: id,
          requestStatus: 'Rejected',
        }),
      ]);
    });
  });
});
