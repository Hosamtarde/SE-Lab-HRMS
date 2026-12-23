import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { LoginResponse } from '../src/auth/auth.types';
import { Role } from '../src/common/enums/role.enum';
import { EmployeeResponse } from '../src/employees/employees.service';
import { Department } from '../src/employees/entities/department.entity';
import { EmployeeProfile } from '../src/employees/entities/employee-profile.entity';
import { User } from '../src/employees/entities/user.entity';
import {
  createAuthTestApp,
  TEST_ADMIN,
  TEST_EMPLOYEE,
  TEST_MANAGER,
} from './utils/auth-test-app';
import { bodyOf, messageOf } from './utils/response-body';

const UNKNOWN_ID = 999999;
// The start of every bcrypt hash.
const HASH_PREFIX = '$2b$';
const OMAR = { email: 'omar@company.com', password: 'Secret@123' };

describe('Deactivate an employee (e2e)', () => {
  let app: INestApplication<App>;
  let dataSource: DataSource;
  let omar: { userId: number; departmentId: number; managerId: number };
  let omarToken: string;
  const tokens = {} as Record<Role, string>;
  const userIds = {} as Record<Role, number>;

  const login = (credentials: { email: string; password: string }) =>
    request(app.getHttpServer()).post('/api/auth/login').send(credentials);

  function send(method: 'get' | 'patch', path: string, token?: string) {
    const req = request(app.getHttpServer())[method](path);
    if (token) {
      req.set('Authorization', `Bearer ${token}`);
    }
    return req;
  }

  const deactivate = (id: number | string, token = tokens[Role.HRAdmin]) =>
    send('patch', `/api/employees/${id}/deactivate`, token);

  const managerIds = async () =>
    bodyOf<{ userId: number }[]>(
      await send('get', '/api/employees/managers', tokens[Role.HRAdmin]),
    ).map((manager) => manager.userId);

  beforeAll(async () => {
    app = await createAuthTestApp();
    dataSource = app.get(DataSource);

    const accounts = [
      [Role.Employee, TEST_EMPLOYEE],
      [Role.Manager, TEST_MANAGER],
      [Role.HRAdmin, TEST_ADMIN],
    ] as const;
    for (const [role, credentials] of accounts) {
      const res = await login(credentials).expect(200);
      tokens[role] = bodyOf<LoginResponse>(res).token;
      userIds[role] = bodyOf<LoginResponse>(res).user.userId;
    }

    // A Manager, so the managers list can be checked as well.
    const finance = await dataSource.manager.findOneByOrFail(Department, {
      departmentName: 'Finance',
    });
    const created = await request(app.getHttpServer())
      .post('/api/employees')
      .set('Authorization', `Bearer ${tokens[Role.HRAdmin]}`)
      .send({
        ...OMAR,
        firstName: 'Omar',
        lastName: 'Khalil',
        role: Role.Manager,
        position: 'Finance Manager',
        hireDate: '2026-01-15',
        departmentId: finance.departmentId,
        managerId: userIds[Role.HRAdmin],
      })
      .expect(201);
    omar = bodyOf<EmployeeResponse>(created);
    omarToken = bodyOf<LoginResponse>(await login(OMAR).expect(200)).token;
  }, 60000);

  afterAll(async () => {
    await app?.close();
  });

  describe('access', () => {
    it('answers 401 without a token', async () => {
      const res = await send(
        'patch',
        `/api/employees/${omar.userId}/deactivate`,
      );
      expect(res.status).toBe(401);
    });

    it.each([Role.Employee, Role.Manager])(
      'answers 403 for %s',
      async (role) => {
        expect((await deactivate(omar.userId, tokens[role])).status).toBe(403);
      },
    );

    it('left the employee active after the blocked requests', async () => {
      const user = await dataSource.manager.findOneByOrFail(User, {
        userId: omar.userId,
      });
      expect(user.status).toBe(true);
    });
  });

  it('answers 404 for an unknown id', async () => {
    const res = await deactivate(UNKNOWN_ID);
    expect(res.status).toBe(404);
    expect(messageOf(res)).toBe('Employee not found');
  });

  it('answers 400 for an id that is not a number', async () => {
    expect((await deactivate('abc')).status).toBe(400);
  });

  it('answers 400 when the HR Admin deactivates their own account', async () => {
    const res = await deactivate(userIds[Role.HRAdmin]);

    expect(res.status).toBe(400);
    expect(messageOf(res)).toBe('You cannot deactivate your own account');
    const admin = await dataSource.manager.findOneByOrFail(User, {
      userId: userIds[Role.HRAdmin],
    });
    expect(admin.status).toBe(true);
  });

  describe('a successful deactivation', () => {
    beforeAll(async () => {
      // Before: Omar logs in, works with his token and is a manager option.
      expect((await send('get', '/api/protected-test', omarToken)).status).toBe(
        200,
      );
      expect(await managerIds()).toContain(omar.userId);
    });

    it('answers 200 with the inactive employee and keeps every row', async () => {
      const res = await deactivate(omar.userId);

      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        userId: omar.userId,
        firstName: 'Omar',
        lastName: 'Khalil',
        email: OMAR.email,
        role: Role.Manager,
        status: false,
        position: 'Finance Manager',
        hireDate: '2026-01-15',
        departmentId: omar.departmentId,
        departmentName: 'Finance',
        managerId: userIds[Role.HRAdmin],
        managerName: 'System Admin',
      });
      const text = JSON.stringify(res.body);
      expect(text).not.toContain('password');
      expect(text).not.toContain(HASH_PREFIX);

      const user = await dataSource.manager.findOneBy(User, {
        userId: omar.userId,
      });
      expect(user).toMatchObject({ status: false, email: OMAR.email });
      expect(
        await dataSource.manager.existsBy(EmployeeProfile, {
          userId: omar.userId,
        }),
      ).toBe(true);
    });

    it('shows the employee as inactive in GET /api/employees/:id', async () => {
      const res = await send(
        'get',
        `/api/employees/${omar.userId}`,
        tokens[Role.HRAdmin],
      );
      expect(res.status).toBe(200);
      expect(bodyOf<EmployeeResponse>(res).status).toBe(false);
    });

    it('stops the employee from logging in with the generic message', async () => {
      const res = await login(OMAR);

      expect(res.status).toBe(401);
      expect(messageOf(res)).toBe('Invalid email or password');
      expect(res.body).not.toHaveProperty('token');
    });

    it('rejects the token issued before the deactivation', async () => {
      expect((await send('get', '/api/protected-test', omarToken)).status).toBe(
        401,
      );
      expect(
        (await send('get', '/api/employees/managers', omarToken)).status,
      ).toBe(401);
    });

    it('removes the employee from the managers list', async () => {
      expect(await managerIds()).not.toContain(omar.userId);
    });

    it('answers 409 for a second call', async () => {
      const res = await deactivate(omar.userId);

      expect(res.status).toBe(409);
      expect(messageOf(res)).toBe('Employee is already deactivated');
    });
  });
});
