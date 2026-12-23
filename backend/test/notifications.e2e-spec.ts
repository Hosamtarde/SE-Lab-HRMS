import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { Clock, LocalMoment } from '../src/attendance/clock';
import { LoginResponse } from '../src/auth/auth.types';
import { Role } from '../src/common/enums/role.enum';
import { Department } from '../src/employees/entities/department.entity';
import { Notification } from '../src/notifications/entities/notification.entity';
import { NotificationItem } from '../src/notifications/notifications.types';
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
const PASSWORD = 'Secret@123';
const UNKNOWN_ID = 999999;

type RequestType = 'leave' | 'loan' | 'permission';
type Action = 'approve' | 'reject';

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

const TYPE_LABELS: Record<RequestType, string> = {
  leave: 'Leave',
  loan: 'Loan',
  permission: 'Permission',
};

const DONE: Record<Action, string> = {
  approve: 'approved',
  reject: 'rejected',
};

interface Session {
  token: string;
  userId: number;
}

interface NotificationEntry {
  notificationId: number;
  title: string;
  message: string;
  notificationType: string;
  isRead: boolean;
  createdAt: string;
}

describe('Notifications (e2e)', () => {
  let app: INestApplication<App>;
  let dataSource: DataSource;
  let now: LocalMoment;
  // The seeded employee is in the team of the seeded manager.
  let employee: Session;
  let manager: Session;
  let admin: Session;
  // An employee of another team, to check that nobody sees another's data.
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
    action: Action,
  ) =>
    request(app.getHttpServer())
      .patch(`/api/requests/${type}/${id}/${action}`)
      .set('Authorization', `Bearer ${session.token}`);

  const list = (session?: Session) => {
    const req = request(app.getHttpServer()).get('/api/notifications');
    return session ? req.set('Authorization', `Bearer ${session.token}`) : req;
  };

  const unreadCount = (session?: Session) => {
    const req = request(app.getHttpServer()).get(
      '/api/notifications/unread-count',
    );
    return session ? req.set('Authorization', `Bearer ${session.token}`) : req;
  };

  const markRead = (session: Session | undefined, id: number | string) => {
    const req = request(app.getHttpServer()).patch(
      `/api/notifications/${id}/read`,
    );
    return session ? req.set('Authorization', `Bearer ${session.token}`) : req;
  };

  const notificationsOf = async (
    session: Session,
  ): Promise<NotificationEntry[]> =>
    bodyOf<NotificationEntry[]>(await list(session).expect(200));

  // Submits a request as the seeded employee and lets the seeded manager decide it.
  async function decidedRequest(
    type: RequestType,
    action: Action,
  ): Promise<number> {
    const id = await submit(employee, type);
    await decide(manager, type, id, action).expect(200);
    return id;
  }

  const storedRows = () =>
    dataSource.query(
      'SELECT user_id, title, message, notification_type, is_read FROM notifications ORDER BY notification_id',
    );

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
    await request(app.getHttpServer())
      .post('/api/employees')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({
        email: 'lina@company.com',
        password: PASSWORD,
        firstName: 'Lina',
        lastName: 'Khalil',
        role: Role.Employee,
        position: 'Sales',
        hireDate: '2026-01-15',
        departmentId: sales.departmentId,
        managerId: admin.userId,
      })
      .expect(201);
    lina = await login('lina@company.com', PASSWORD);
  }, 60000);

  beforeEach(async () => {
    now = { date: TODAY, time: '09:00:00' };
    await dataSource.manager.clear(Notification);
    await dataSource.manager.clear(LeaveRequest);
    await dataSource.manager.clear(LoanRequest);
    await dataSource.manager.clear(PermissionRequest);
  });

  afterAll(async () => {
    await app?.close();
  });

  describe('access', () => {
    const routes: [string, () => request.Test][] = [
      ['GET /api/notifications', () => list()],
      ['GET /api/notifications/unread-count', () => unreadCount()],
      ['PATCH /api/notifications/:id/read', () => markRead(undefined, 1)],
    ];

    it.each(routes)('%s answers 401 without a token', async (_, send) => {
      expect((await send()).status).toBe(401);
    });

    it('answers 401 with an invalid token', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/notifications')
        .set('Authorization', 'Bearer not-a-token');

      expect(res.status).toBe(401);
    });

    it.each([
      ['Employee', () => employee],
      ['Manager', () => manager],
      ['HR Admin', () => admin],
    ])(
      'is open to the %s, with an empty list and a zero count at first',
      async (_, session) => {
        expect((await list(session()).expect(200)).body).toEqual([]);
        expect((await unreadCount(session()).expect(200)).body).toEqual({
          count: 0,
        });
      },
    );
  });

  describe('a processed request notifies its employee', () => {
    const cases: [RequestType, Action][] = [
      ['leave', 'approve'],
      ['leave', 'reject'],
      ['loan', 'approve'],
      ['loan', 'reject'],
      ['permission', 'approve'],
      ['permission', 'reject'],
    ];

    it.each(cases)('a %s request that is %sd', async (type, action) => {
      await decidedRequest(type, action);

      const notifications = await notificationsOf(employee);
      expect(notifications).toHaveLength(1);
      expect(notifications[0]).toEqual({
        notificationId: expect.any(Number) as number,
        title: `${TYPE_LABELS[type]} request ${DONE[action]}`,
        message: `Your ${type} request was ${DONE[action]}.`,
        notificationType: 'request',
        isRead: false,
        createdAt: expect.any(String) as string,
      });
      expect(await storedRows()).toEqual([
        {
          user_id: employee.userId,
          title: `${TYPE_LABELS[type]} request ${DONE[action]}`,
          message: `Your ${type} request was ${DONE[action]}.`,
          notification_type: 'request',
          is_read: 0,
        },
      ]);
    });

    it('also notifies when the HR Admin processes the request', async () => {
      const id = await submit(employee, 'loan');
      await decide(admin, 'loan', id, 'reject').expect(200);

      const [notification] = await notificationsOf(employee);
      expect(notification.title).toBe('Loan request rejected');
      expect(notification.message).not.toContain('1500');
    });

    it('lists the notifications newest first', async () => {
      await decidedRequest('leave', 'approve');
      await decidedRequest('loan', 'reject');

      const titles = (await notificationsOf(employee)).map(
        (entry) => entry.title,
      );
      expect(titles).toEqual([
        'Loan request rejected',
        'Leave request approved',
      ]);
    });

    it('is not seen by any other user', async () => {
      await decidedRequest('leave', 'approve');

      for (const other of [manager, admin, lina]) {
        expect(await notificationsOf(other)).toEqual([]);
        expect((await unreadCount(other).expect(200)).body).toEqual({
          count: 0,
        });
      }
    });
  });

  describe('a failed decision notifies nobody', () => {
    it('creates no notification for a 409 on a request that was already processed', async () => {
      const id = await decidedRequest('leave', 'approve');

      await decide(manager, 'leave', id, 'reject').expect(409);

      expect(await storedRows()).toHaveLength(1);
      expect((await notificationsOf(employee))[0].title).toBe(
        'Leave request approved',
      );
    });

    it('creates no notification for a 404 or a 403', async () => {
      const id = await submit(manager, 'permission');

      await decide(manager, 'leave', UNKNOWN_ID, 'approve').expect(404);
      await decide(manager, 'permission', id, 'approve').expect(403);

      expect(await storedRows()).toEqual([]);
    });
  });

  describe('PATCH /api/notifications/:id/read', () => {
    it('marks an own notification as read and lowers the unread count', async () => {
      await decidedRequest('leave', 'approve');
      await decidedRequest('loan', 'approve');
      expect((await unreadCount(employee).expect(200)).body).toEqual({
        count: 2,
      });
      const [newest] = await notificationsOf(employee);

      const res = await markRead(employee, newest.notificationId).expect(200);

      expect(res.body).toEqual({ ...newest, isRead: true });
      expect((await unreadCount(employee).expect(200)).body).toEqual({
        count: 1,
      });
      const [first, second] = await notificationsOf(employee);
      expect(first.isRead).toBe(true);
      expect(second.isRead).toBe(false);
    });

    it('is idempotent', async () => {
      await decidedRequest('permission', 'reject');
      const [notification] = await notificationsOf(employee);

      await markRead(employee, notification.notificationId).expect(200);
      const res = await markRead(employee, notification.notificationId).expect(
        200,
      );

      expect(bodyOf<NotificationItem>(res).isRead).toBe(true);
      expect((await unreadCount(employee).expect(200)).body).toEqual({
        count: 0,
      });
    });

    it('answers 404 for a notification of another user and leaves it unread', async () => {
      await decidedRequest('leave', 'reject');
      const [notification] = await notificationsOf(employee);

      for (const other of [lina, manager, admin]) {
        const res = await markRead(other, notification.notificationId);
        expect(res.status).toBe(404);
        expect(messageOf(res)).toBe('Notification not found');
      }

      expect((await unreadCount(employee).expect(200)).body).toEqual({
        count: 1,
      });
    });

    it('answers 404 for an unknown id', async () => {
      const res = await markRead(employee, UNKNOWN_ID);

      expect(res.status).toBe(404);
    });

    it.each(['abc', '1.5'])(
      'answers 400 for the invalid id "%s"',
      async (id) => {
        const res = await markRead(employee, id);

        expect(res.status).toBe(400);
      },
    );
  });
});
