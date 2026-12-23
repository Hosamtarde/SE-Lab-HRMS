import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { Clock, LocalMoment } from '../src/attendance/clock';
import { LoginResponse } from '../src/auth/auth.types';
import { LeaveRequest } from '../src/requests/entities/leave-request.entity';
import { LoanRequest } from '../src/requests/entities/loan-request.entity';
import { PermissionRequest } from '../src/requests/entities/permission-request.entity';
import { LoanRequestItem, RequestItem } from '../src/requests/requests.types';
import {
  createAuthTestApp,
  TEST_ADMIN,
  TEST_EMPLOYEE,
  TEST_MANAGER,
} from './utils/auth-test-app';
import { bodyOf, messageOf } from './utils/response-body';

const TODAY = '2026-03-10';
// One entry of GET /api/requests/mine as JSON.
interface MineEntry {
  type: string;
  requestId: number;
  requestStatus: string;
  createdAt: string;
}

const PATHS = {
  leave: '/api/requests/leave',
  loan: '/api/requests/loan',
  permission: '/api/requests/permission',
  mine: '/api/requests/mine',
};

const LEAVE = {
  leaveType: 'Annual',
  startDate: '2026-03-15',
  endDate: '2026-03-17',
  reason: 'Family trip',
};
const LOAN = { loanAmount: 1500.5, reason: 'Car repair' };
const PERMISSION = {
  permissionDate: TODAY,
  startTime: '10:00',
  endTime: '12:30',
  reason: 'Doctor visit',
};

// Fields the client must never be able to set.
const FORGED = {
  requestStatus: 'Approved',
  request_status: 'Approved',
  status: 'Approved',
  userId: 1,
  user_id: 1,
  approvedBy: 1,
  approved_by: 1,
  approver: 1,
};

interface Session {
  token: string;
  userId: number;
}

describe('Requests: submit and list own requests (e2e)', () => {
  let app: INestApplication<App>;
  let dataSource: DataSource;
  // The server clock is fixed to this moment in every test.
  let now: LocalMoment;
  let employee: Session;
  let manager: Session;
  let admin: Session;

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

  const post = (path: string, session: Session, body: object) =>
    request(app.getHttpServer())
      .post(path)
      .set('Authorization', `Bearer ${session.token}`)
      .send(body);

  const mine = (session: Session) =>
    request(app.getHttpServer())
      .get(PATHS.mine)
      .set('Authorization', `Bearer ${session.token}`);

  // The row as MySQL stores it, read without the entity. DATE columns are
  // read as YYYY-MM-DD text.
  async function storedRow(
    table: string,
    idColumn: string,
    id: number,
    dateColumns: string[] = [],
  ) {
    const dates = dateColumns
      .map((column) => `, DATE_FORMAT(${column}, '%Y-%m-%d') AS ${column}`)
      .join('');
    const [row] = await dataSource.query<Record<string, unknown>[]>(
      `SELECT *${dates} FROM ${table} WHERE ${idColumn} = ?`,
      [id],
    );
    return row;
  }

  beforeAll(async () => {
    app = await createAuthTestApp();
    dataSource = app.get(DataSource);
    jest.spyOn(app.get(Clock), 'now').mockImplementation(() => now);
    employee = await login(TEST_EMPLOYEE);
    manager = await login(TEST_MANAGER);
    admin = await login(TEST_ADMIN);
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

  describe('without a token', () => {
    it.each([
      ['POST', PATHS.leave],
      ['POST', PATHS.loan],
      ['POST', PATHS.permission],
      ['GET', PATHS.mine],
    ])('%s %s answers 401', async (method, path) => {
      const server = request(app.getHttpServer());
      const res =
        method === 'GET'
          ? await server.get(path)
          : await server.post(path).send(LEAVE);

      expect(res.status).toBe(401);
    });

    it('answers 401 with an invalid token', async () => {
      const res = await request(app.getHttpServer())
        .post(PATHS.loan)
        .set('Authorization', 'Bearer not-a-token')
        .send(LOAN);

      expect(res.status).toBe(401);
      expect(await dataSource.manager.count(LoanRequest)).toBe(0);
    });
  });

  describe('POST /api/requests/leave', () => {
    it('answers 201 with the Pending request and stores it for the caller', async () => {
      const res = await post(PATHS.leave, employee, LEAVE);

      expect(res.status).toBe(201);
      expect(res.body).toMatchObject({
        type: 'leave',
        requestStatus: 'Pending',
        ...LEAVE,
      });
      expect(typeof bodyOf<RequestItem>(res).requestId).toBe('number');
      expect(bodyOf<RequestItem>(res).createdAt).toEqual(expect.any(String));

      const row = await storedRow(
        'leave_requests',
        'leave_request_id',
        bodyOf<RequestItem>(res).requestId,
        ['start_date', 'end_date'],
      );
      expect(row).toMatchObject({
        user_id: employee.userId,
        leave_type: 'Annual',
        start_date: '2026-03-15',
        end_date: '2026-03-17',
        reason: 'Family trip',
        request_status: 'Pending',
        approved_by: null,
      });
    });
  });

  describe('POST /api/requests/loan', () => {
    it('answers 201 with the Pending request and stores it for the caller', async () => {
      const res = await post(PATHS.loan, employee, LOAN);

      expect(res.status).toBe(201);
      expect(res.body).toMatchObject({
        type: 'loan',
        requestStatus: 'Pending',
        loanAmount: 1500.5,
        reason: 'Car repair',
      });
      expect(typeof bodyOf<RequestItem>(res).requestId).toBe('number');

      const row = await storedRow(
        'loan_requests',
        'loan_id',
        bodyOf<RequestItem>(res).requestId,
      );
      expect(row).toMatchObject({
        user_id: employee.userId,
        loan_amount: '1500.50',
        reason: 'Car repair',
        request_status: 'Pending',
        approved_by: null,
      });
    });

    it('stores the largest amount of DECIMAL(10,2) exactly', async () => {
      const res = await post(PATHS.loan, employee, {
        ...LOAN,
        loanAmount: 99999999.99,
      });

      expect(res.status).toBe(201);
      expect(bodyOf<LoanRequestItem>(res).loanAmount).toBe(99999999.99);
      const row = await storedRow(
        'loan_requests',
        'loan_id',
        bodyOf<RequestItem>(res).requestId,
      );
      expect(row.loan_amount).toBe('99999999.99');
    });
  });

  describe('POST /api/requests/permission', () => {
    it('answers 201 with the Pending request and stores it for the caller', async () => {
      const res = await post(PATHS.permission, employee, PERMISSION);

      expect(res.status).toBe(201);
      expect(res.body).toMatchObject({
        type: 'permission',
        requestStatus: 'Pending',
        permissionDate: TODAY,
        startTime: '10:00:00',
        endTime: '12:30:00',
        reason: 'Doctor visit',
      });
      expect(typeof bodyOf<RequestItem>(res).requestId).toBe('number');

      const row = await storedRow(
        'permission_requests',
        'permission_id',
        bodyOf<RequestItem>(res).requestId,
        ['permission_date'],
      );
      expect(row).toMatchObject({
        user_id: employee.userId,
        permission_date: TODAY,
        start_time: '10:00:00',
        end_time: '12:30:00',
        reason: 'Doctor visit',
        request_status: 'Pending',
        approved_by: null,
      });
    });
  });

  describe('fields the client must not set', () => {
    it.each([
      ['leave', PATHS.leave, LEAVE, 'leave_requests', 'leave_request_id'],
      ['loan', PATHS.loan, LOAN, 'loan_requests', 'loan_id'],
      [
        'permission',
        PATHS.permission,
        PERMISSION,
        'permission_requests',
        'permission_id',
      ],
    ])(
      'ignores a status, user and approver in the body of a %s request',
      async (_, path, body, table, idColumn) => {
        const res = await post(path, employee, { ...body, ...FORGED });

        expect(res.status).toBe(201);
        expect(bodyOf<RequestItem>(res).requestStatus).toBe('Pending');
        expect(res.body).not.toHaveProperty('userId');
        expect(res.body).not.toHaveProperty('approvedBy');

        const row = await storedRow(
          table,
          idColumn,
          bodyOf<RequestItem>(res).requestId,
        );
        expect(row.user_id).toBe(employee.userId);
        expect(row.user_id).not.toBe(FORGED.userId);
        expect(row.request_status).toBe('Pending');
        expect(row.approved_by).toBeNull();
      },
    );
  });

  describe('validation', () => {
    async function expect400(path: string, body: object, message: string) {
      const res = await post(path, employee, body);

      expect(res.status).toBe(400);
      const messages = ([] as string[]).concat(messageOf(res));
      expect(messages).toContain(message);
    }

    afterEach(async () => {
      // Nothing is stored for a rejected request.
      expect(await dataSource.manager.count(LeaveRequest)).toBe(0);
      expect(await dataSource.manager.count(LoanRequest)).toBe(0);
      expect(await dataSource.manager.count(PermissionRequest)).toBe(0);
    });

    describe('leave', () => {
      it.each<[string, object, string]>([
        [
          'an end date before the start date',
          { endDate: '2026-03-14' },
          'The end date cannot be before the start date',
        ],
        [
          'a start date in the past',
          { startDate: '2026-03-09', endDate: '2026-03-12' },
          'The start date cannot be in the past',
        ],
        ['no reason', { reason: undefined }, 'reason is required'],
        ['a reason of only spaces', { reason: '   ' }, 'reason is required'],
        [
          'a reason over 500 characters',
          { reason: 'a'.repeat(501) },
          'reason must be at most 500 characters',
        ],
        ['no leave type', { leaveType: '' }, 'leaveType is required'],
        [
          'a leave type over 30 characters',
          { leaveType: 'a'.repeat(31) },
          'leaveType must be at most 30 characters',
        ],
        [
          'a start date in another format',
          { startDate: '15/03/2026' },
          'startDate must have the format YYYY-MM-DD',
        ],
        [
          'an end date that does not exist',
          { endDate: '2026-02-30' },
          'endDate must be a valid date',
        ],
      ])('answers 400 for %s', async (_, changes, message) => {
        await expect400(PATHS.leave, { ...LEAVE, ...changes }, message);
      });
    });

    describe('loan', () => {
      it.each<[string, unknown, string]>([
        ['zero', 0, 'loanAmount must be greater than 0'],
        ['a negative amount', -5, 'loanAmount must be greater than 0'],
        [
          'more than 2 decimals',
          10.555,
          'loanAmount must be a number with at most 2 decimals',
        ],
        [
          'an amount too large for the column',
          100000000,
          'loanAmount must not be greater than 99999999.99',
        ],
        [
          'a text',
          'abc',
          'loanAmount must be a number with at most 2 decimals',
        ],
        [
          'no amount',
          undefined,
          'loanAmount must be a number with at most 2 decimals',
        ],
      ])('answers 400 for %s', async (_, loanAmount, message) => {
        await expect400(PATHS.loan, { ...LOAN, loanAmount }, message);
      });

      it('answers 400 without a reason', async () => {
        await expect400(PATHS.loan, { loanAmount: 100 }, 'reason is required');
      });
    });

    describe('permission', () => {
      it.each<[string, object, string]>([
        [
          'a date in the past',
          { permissionDate: '2026-03-09' },
          'The permission date cannot be in the past',
        ],
        [
          'a start time equal to the end time',
          { startTime: '12:30' },
          'The start time must be earlier than the end time',
        ],
        [
          'a start time later than the end time',
          { startTime: '13:00' },
          'The start time must be earlier than the end time',
        ],
        ['no reason', { reason: undefined }, 'reason is required'],
        [
          'an invalid time',
          { endTime: '25:00' },
          'endTime must be a time in the format HH:MM',
        ],
        [
          'an invalid date',
          { permissionDate: '2026-13-01' },
          'permissionDate must be a valid date',
        ],
      ])('answers 400 for %s', async (_, changes, message) => {
        await expect400(
          PATHS.permission,
          { ...PERMISSION, ...changes },
          message,
        );
      });
    });
  });

  describe('GET /api/requests/mine', () => {
    it('returns an empty list when the caller has no requests', async () => {
      const res = await mine(employee);

      expect(res.status).toBe(200);
      expect(res.body).toEqual([]);
    });

    it("returns the caller's requests of all three types, newest first", async () => {
      const leave = await post(PATHS.leave, employee, LEAVE).expect(201);
      const loan = await post(PATHS.loan, employee, LOAN).expect(201);
      const permission = await post(
        PATHS.permission,
        employee,
        PERMISSION,
      ).expect(201);

      const res = await mine(employee);
      const items = bodyOf<MineEntry[]>(res);

      expect(res.status).toBe(200);
      expect(items.map((item) => [item.type, item.requestId])).toEqual([
        ['permission', bodyOf<RequestItem>(permission).requestId],
        ['loan', bodyOf<RequestItem>(loan).requestId],
        ['leave', bodyOf<RequestItem>(leave).requestId],
      ]);
      expect(items[0]).toEqual(permission.body);
      expect(items[1]).toEqual(loan.body);
      expect(items[2]).toEqual(leave.body);
      for (const item of items) {
        expect(item.requestStatus).toBe('Pending');
        expect(item.createdAt).toEqual(expect.any(String));
      }
      const times = items.map((item) => Date.parse(item.createdAt));
      expect([...times].sort((a, b) => b - a)).toEqual(times);
    });

    it("never returns another user's requests", async () => {
      await post(PATHS.leave, employee, LEAVE).expect(201);
      await post(PATHS.loan, employee, LOAN).expect(201);
      const managerLoan = await post(PATHS.loan, manager, {
        ...LOAN,
        loanAmount: 200,
      }).expect(201);

      const managerList = await mine(manager);
      const adminList = await mine(admin);
      const employeeList = await mine(employee);

      expect(managerList.status).toBe(200);
      expect(managerList.body).toEqual([managerLoan.body]);
      expect(adminList.body).toEqual([]);
      expect(employeeList.body).toHaveLength(2);
      expect(
        bodyOf<MineEntry[]>(employeeList).map((item) => item.type),
      ).toEqual(['loan', 'leave']);
    });
  });

  describe('every role can submit', () => {
    it.each([
      ['an employee', () => employee],
      ['a manager', () => manager],
      ['an HR admin', () => admin],
    ])('%s submits all three types', async (_, sessionOf) => {
      const session = sessionOf();

      await post(PATHS.leave, session, LEAVE).expect(201);
      await post(PATHS.loan, session, LOAN).expect(201);
      await post(PATHS.permission, session, PERMISSION).expect(201);

      const res = await mine(session);
      expect(res.status).toBe(200);
      expect(res.body).toHaveLength(3);
      const [rows] = await dataSource.query<Record<string, string>[]>(
        `SELECT
           (SELECT COUNT(*) FROM leave_requests WHERE user_id = ?) AS leaves,
           (SELECT COUNT(*) FROM loan_requests WHERE user_id = ?) AS loans,
           (SELECT COUNT(*) FROM permission_requests WHERE user_id = ?) AS permissions`,
        [session.userId, session.userId, session.userId],
      );
      expect(rows).toEqual({ leaves: '1', loans: '1', permissions: '1' });
    });
  });
});
