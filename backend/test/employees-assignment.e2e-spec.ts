import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { LoginResponse } from '../src/auth/auth.types';
import { Role } from '../src/common/enums/role.enum';
import {
  EmployeeListItem,
  EmployeeResponse,
} from '../src/employees/employees.service';
import { Department } from '../src/employees/entities/department.entity';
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
const INVALID_MANAGER =
  'The selected manager must be an active Manager or HR Admin';

type Row = Record<string, unknown>;

describe('Link an employee to a department and a manager (e2e)', () => {
  let app: INestApplication<App>;
  let dataSource: DataSource;
  const tokens = {} as Record<Role, string>;
  const userIds = {} as Record<Role, number>;
  const departmentIds = {} as Record<string, number>;
  let omarId: number;
  let inactiveManagerId: number;

  const login = (credentials: { email: string; password: string }) =>
    request(app.getHttpServer()).post('/api/auth/login').send(credentials);

  function send(
    method: 'get' | 'patch' | 'post',
    path: string,
    token?: string,
  ) {
    const req = request(app.getHttpServer())[method](path);
    if (token) {
      req.set('Authorization', `Bearer ${token}`);
    }
    return req;
  }

  const assign = (
    id: number | string,
    body: unknown,
    token = tokens[Role.HRAdmin],
  ) =>
    send('patch', `/api/employees/${id}/assignment`, token).send(
      body as object,
    );

  // Every column of both rows, read straight from the database.
  const userRow = async (userId: number): Promise<Row> =>
    (
      await dataSource.query<Row[]>('SELECT * FROM users WHERE user_id = ?', [
        userId,
      ])
    )[0];
  const profileRow = async (userId: number): Promise<Row> =>
    (
      await dataSource.query<Row[]>(
        'SELECT * FROM employee_profiles WHERE user_id = ?',
        [userId],
      )
    )[0];

  async function createManager(email: string, firstName: string) {
    const res = await send('post', '/api/employees', tokens[Role.HRAdmin])
      .send({
        email,
        password: 'Secret@123',
        firstName,
        lastName: 'Khalil',
        role: Role.Manager,
        position: 'Sales Manager',
        hireDate: '2026-01-15',
        departmentId: departmentIds.Sales,
        managerId: userIds[Role.HRAdmin],
      })
      .expect(201);
    return bodyOf<EmployeeResponse>(res).userId;
  }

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
    for (const department of await dataSource.manager.find(Department)) {
      departmentIds[department.departmentName] = department.departmentId;
    }

    omarId = await createManager('omar@company.com', 'Omar');
    inactiveManagerId = await createManager('nadia@company.com', 'Nadia');
    await send(
      'patch',
      `/api/employees/${inactiveManagerId}/deactivate`,
      tokens[Role.HRAdmin],
    ).expect(200);
  }, 60000);

  afterAll(async () => {
    await app?.close();
  });

  // The seeded employee: Information Technology, managed by the seeded Manager.
  const employeeId = () => userIds[Role.Employee];
  const salesWithOmar = () => ({
    departmentId: departmentIds.Sales,
    managerId: omarId,
  });

  describe('requests that change nothing', () => {
    let usersBefore: Row;
    let profileBefore: Row;

    beforeAll(async () => {
      usersBefore = await userRow(employeeId());
      profileBefore = await profileRow(employeeId());
    });

    afterAll(async () => {
      expect(await userRow(employeeId())).toEqual(usersBefore);
      expect(await profileRow(employeeId())).toEqual(profileBefore);
    });

    it('answers 401 without a token', async () => {
      const res = await send(
        'patch',
        `/api/employees/${employeeId()}/assignment`,
      ).send(salesWithOmar());
      expect(res.status).toBe(401);
    });

    it.each([Role.Employee, Role.Manager])(
      'answers 403 for %s',
      async (role) => {
        const res = await assign(employeeId(), salesWithOmar(), tokens[role]);
        expect(res.status).toBe(403);
      },
    );

    it('answers 404 for an unknown employee', async () => {
      const res = await assign(UNKNOWN_ID, salesWithOmar());

      expect(res.status).toBe(404);
      expect(messageOf(res)).toBe('Employee not found');
    });

    it('answers 400 for an id that is not a number', async () => {
      expect((await assign('abc', salesWithOmar())).status).toBe(400);
    });

    it('answers 400 for an unknown department', async () => {
      const res = await assign(employeeId(), {
        departmentId: UNKNOWN_ID,
        managerId: omarId,
      });

      expect(res.status).toBe(400);
      expect(messageOf(res)).toBe('Department not found');
    });

    it.each([
      ['an unknown user', () => UNKNOWN_ID],
      ['an inactive Manager', () => inactiveManagerId],
      ['a user with the Employee role', () => userIds[Role.Employee]],
    ])('answers 400 when the manager is %s', async (_case, managerId) => {
      // The seeded Manager is the target, so the Employee is not their own manager.
      const res = await assign(userIds[Role.Manager], {
        departmentId: departmentIds.Sales,
        managerId: managerId(),
      });

      expect(res.status).toBe(400);
      expect(messageOf(res)).toBe(INVALID_MANAGER);
    });

    it.each([
      ['an Employee', Role.Employee],
      ['a Manager', Role.Manager],
    ])('answers 400 when %s is their own manager', async (_case, role) => {
      const res = await assign(userIds[role], {
        departmentId: departmentIds.Sales,
        managerId: userIds[role],
      });

      expect(res.status).toBe(400);
      expect(messageOf(res)).toBe('An employee cannot be their own manager');
    });

    it.each([
      ['an empty body', {}],
      ['a missing departmentId', { managerId: 1 }],
      ['a missing managerId', { departmentId: 1 }],
      ['a string id', { departmentId: '1', managerId: 1 }],
      ['a decimal id', { departmentId: 1, managerId: 1.5 }],
      ['a zero id', { departmentId: 0, managerId: 1 }],
      ['a negative id', { departmentId: 1, managerId: -2 }],
      ['null', { departmentId: null, managerId: 1 }],
    ])('answers 400 for %s', async (_case, body) => {
      const res = await assign(employeeId(), body);
      expect(res.status).toBe(400);
    });
  });

  describe('a successful assignment', () => {
    let usersBefore: Row;
    let profileBefore: Row;

    beforeAll(async () => {
      usersBefore = await userRow(employeeId());
      profileBefore = await profileRow(employeeId());
      expect(profileBefore).toMatchObject({
        department_id: departmentIds['Information Technology'],
        manager_id: userIds[Role.Manager],
      });
    });

    it('answers 200 with the employee in the shape of GET /api/employees/:id', async () => {
      const res = await assign(employeeId(), {
        ...salesWithOmar(),
        // Unknown fields are stripped and change nothing.
        position: 'Changed',
      });

      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        userId: employeeId(),
        firstName: 'Team',
        lastName: 'Employee',
        email: TEST_EMPLOYEE.email,
        role: Role.Employee,
        status: true,
        position: 'Software Developer',
        hireDate: '2024-03-01',
        departmentId: departmentIds.Sales,
        departmentName: 'Sales',
        managerId: omarId,
        managerName: 'Omar Khalil',
      });
      const text = JSON.stringify(res.body);
      expect(text).not.toContain('password');
      expect(text).not.toContain(HASH_PREFIX);

      const details = await send(
        'get',
        `/api/employees/${employeeId()}`,
        tokens[Role.HRAdmin],
      ).expect(200);
      expect(details.body).toEqual(res.body);
    });

    it('changes only department_id and manager_id of the profile row', async () => {
      expect(await profileRow(employeeId())).toEqual({
        ...profileBefore,
        department_id: departmentIds.Sales,
        manager_id: omarId,
      });
      expect(await userRow(employeeId())).toEqual(usersBefore);
    });

    it('shows the new department and manager in GET /api/employees', async () => {
      const res = await send(
        'get',
        '/api/employees',
        tokens[Role.HRAdmin],
      ).expect(200);

      const row = bodyOf<EmployeeListItem[]>(res).find(
        (employee: { userId: number }) => employee.userId === employeeId(),
      );
      expect(row).toMatchObject({
        departmentName: 'Sales',
        managerName: 'Omar Khalil',
      });
      expect(JSON.stringify(res.body)).not.toContain(HASH_PREFIX);
    });

    it('lets the HR Admin stay their own manager', async () => {
      const adminId = userIds[Role.HRAdmin];
      const profile = await profileRow(adminId);

      const res = await assign(adminId, {
        departmentId: departmentIds.Finance,
        managerId: adminId,
      });

      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({
        departmentName: 'Finance',
        managerId: adminId,
        managerName: 'System Admin',
      });
      expect(await profileRow(adminId)).toEqual({
        ...profile,
        department_id: departmentIds.Finance,
      });
    });
  });
});
