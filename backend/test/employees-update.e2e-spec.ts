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
import { EmployeesRepository } from '../src/employees/repositories/employees.repository';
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

describe('List, view and update employees (e2e)', () => {
  let app: INestApplication<App>;
  let dataSource: DataSource;
  let sara: { userId: number; departmentId: number; managerId: number };
  let saraHash: string;
  const tokens = {} as Record<Role, string>;
  const userIds = {} as Record<Role, number>;

  beforeAll(async () => {
    app = await createAuthTestApp();
    dataSource = app.get(DataSource);

    const accounts = [
      [Role.Employee, TEST_EMPLOYEE],
      [Role.Manager, TEST_MANAGER],
      [Role.HRAdmin, TEST_ADMIN],
    ] as const;
    for (const [role, credentials] of accounts) {
      const res = await request(app.getHttpServer())
        .post('/api/auth/login')
        .send(credentials)
        .expect(200);
      tokens[role] = bodyOf<LoginResponse>(res).token;
      userIds[role] = bodyOf<LoginResponse>(res).user.userId;
    }

    const finance = await dataSource.manager.findOneByOrFail(Department, {
      departmentName: 'Finance',
    });
    const created = await request(app.getHttpServer())
      .post('/api/employees')
      .set('Authorization', `Bearer ${tokens[Role.HRAdmin]}`)
      .send({
        firstName: 'Sara',
        lastName: 'Ahmad',
        email: 'sara@company.com',
        password: 'Secret@123',
        role: Role.Employee,
        position: 'Accountant',
        hireDate: '2026-01-15',
        departmentId: finance.departmentId,
        managerId: userIds[Role.Manager],
      })
      .expect(201);
    sara = bodyOf<EmployeeResponse>(created);
    saraHash = (
      await dataSource.manager.findOneByOrFail(User, { userId: sara.userId })
    ).password;
  }, 60000);

  afterAll(async () => {
    await app?.close();
  });

  function send(
    method: 'get' | 'patch',
    path: string,
    token?: string,
    body?: object,
  ) {
    const req = request(app.getHttpServer())[method](path);
    if (token) {
      req.set('Authorization', `Bearer ${token}`);
    }
    return body ? req.send(body) : req;
  }

  const patch = (id: number, body: object, token = tokens[Role.HRAdmin]) =>
    send('patch', `/api/employees/${id}`, token, body);

  function expectNoPassword(body: unknown) {
    const text = JSON.stringify(body);
    expect(text).not.toContain('password');
    expect(text).not.toContain(HASH_PREFIX);
  }

  const findUser = (userId: number) =>
    dataSource.manager.findOneByOrFail(User, { userId });
  const findProfile = (userId: number) =>
    dataSource.manager.findOneByOrFail(EmployeeProfile, { userId });

  describe('GET /api/employees', () => {
    it('lists every employee for the HR Admin, sorted by name', async () => {
      const res = await send('get', '/api/employees', tokens[Role.HRAdmin]);

      expect(res.status).toBe(200);
      expect(res.body).toEqual([
        {
          userId: sara.userId,
          firstName: 'Sara',
          lastName: 'Ahmad',
          email: 'sara@company.com',
          role: Role.Employee,
          status: true,
          position: 'Accountant',
          hireDate: '2026-01-15',
          departmentName: 'Finance',
          managerName: 'Team Manager',
        },
        {
          userId: userIds[Role.HRAdmin],
          firstName: 'System',
          lastName: 'Admin',
          email: TEST_ADMIN.email,
          role: Role.HRAdmin,
          status: true,
          position: 'HR Administrator',
          hireDate: '2024-01-01',
          departmentName: 'Human Resources',
          managerName: 'System Admin',
        },
        {
          userId: userIds[Role.Employee],
          firstName: 'Team',
          lastName: 'Employee',
          email: TEST_EMPLOYEE.email,
          role: Role.Employee,
          status: true,
          position: 'Software Developer',
          hireDate: '2024-03-01',
          departmentName: 'Information Technology',
          managerName: 'Team Manager',
        },
        {
          userId: userIds[Role.Manager],
          firstName: 'Team',
          lastName: 'Manager',
          email: TEST_MANAGER.email,
          role: Role.Manager,
          status: true,
          position: 'IT Manager',
          hireDate: '2024-02-01',
          departmentName: 'Information Technology',
          managerName: 'System Admin',
        },
      ]);
      expectNoPassword(res.body);
    });
  });

  describe('GET /api/employees/:id', () => {
    it('returns one employee with the department and manager ids', async () => {
      const res = await send(
        'get',
        `/api/employees/${sara.userId}`,
        tokens[Role.HRAdmin],
      );

      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        userId: sara.userId,
        firstName: 'Sara',
        lastName: 'Ahmad',
        email: 'sara@company.com',
        role: Role.Employee,
        status: true,
        position: 'Accountant',
        hireDate: '2026-01-15',
        departmentId: sara.departmentId,
        departmentName: 'Finance',
        managerId: userIds[Role.Manager],
        managerName: 'Team Manager',
      });
      expectNoPassword(res.body);
    });

    it('answers 404 for an unknown id', async () => {
      const res = await send(
        'get',
        `/api/employees/${UNKNOWN_ID}`,
        tokens[Role.HRAdmin],
      );
      expect(res.status).toBe(404);
      expect(messageOf(res)).toBe('Employee not found');
    });

    it('answers 400 for an id that is not a number', async () => {
      const res = await send('get', '/api/employees/abc', tokens[Role.HRAdmin]);
      expect(res.status).toBe(400);
    });
  });

  describe('PATCH /api/employees/:id', () => {
    it('updates the users row and the employee_profiles row', async () => {
      const res = await patch(sara.userId, {
        firstName: 'Sarah',
        lastName: 'Saleh',
        email: 'sarah@company.com',
        role: Role.Manager,
        position: 'Senior Accountant',
        hireDate: '2026-02-01',
      });

      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        userId: sara.userId,
        firstName: 'Sarah',
        lastName: 'Saleh',
        email: 'sarah@company.com',
        role: Role.Manager,
        status: true,
        position: 'Senior Accountant',
        hireDate: '2026-02-01',
        departmentId: sara.departmentId,
        departmentName: 'Finance',
        managerId: userIds[Role.Manager],
        managerName: 'Team Manager',
      });
      expectNoPassword(res.body);

      expect(await findUser(sara.userId)).toMatchObject({
        firstName: 'Sarah',
        lastName: 'Saleh',
        email: 'sarah@company.com',
        role: Role.Manager,
        status: true,
        password: saraHash,
      });
      expect(await findProfile(sara.userId)).toMatchObject({
        position: 'Senior Accountant',
        hireDate: '2026-02-01',
        departmentId: sara.departmentId,
        managerId: userIds[Role.Manager],
      });
    });

    it('changes only the fields that are sent', async () => {
      const res = await patch(sara.userId, { position: 'Auditor' });

      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({
        firstName: 'Sarah',
        email: 'sarah@company.com',
        position: 'Auditor',
        hireDate: '2026-02-01',
      });
    });

    it('ignores department, manager, status and password', async () => {
      const technology = await dataSource.manager.findOneByOrFail(Department, {
        departmentName: 'Information Technology',
      });
      const res = await patch(sara.userId, {
        position: 'Auditor',
        departmentId: technology.departmentId,
        managerId: userIds[Role.HRAdmin],
        status: false,
        password: 'Another@123',
      });

      expect(res.status).toBe(200);
      expect(await findUser(sara.userId)).toMatchObject({
        status: true,
        password: saraHash,
      });
      expect(await findProfile(sara.userId)).toMatchObject({
        departmentId: sara.departmentId,
        managerId: userIds[Role.Manager],
      });
    });

    it('keeps the own email of the employee', async () => {
      const res = await patch(sara.userId, {
        email: 'sarah@company.com',
        lastName: 'Ahmad',
      });

      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({
        email: 'sarah@company.com',
        lastName: 'Ahmad',
      });
    });

    it('answers 409 for the email of another user', async () => {
      const res = await patch(sara.userId, {
        email: TEST_EMPLOYEE.email,
        firstName: 'Changed',
      });

      expect(res.status).toBe(409);
      expect(messageOf(res)).toBe('An employee with this email already exists');
      expect(await findUser(sara.userId)).toMatchObject({
        email: 'sarah@company.com',
        firstName: 'Sarah',
      });
    });

    it('answers 404 for an unknown id', async () => {
      const res = await patch(UNKNOWN_ID, { firstName: 'Nobody' });
      expect(res.status).toBe(404);
      expect(messageOf(res)).toBe('Employee not found');
    });

    it.each([
      ['an empty body', {}],
      ['only fields that cannot be edited here', { departmentId: 1 }],
      ['a bad email', { email: 'not-an-email' }],
      ['an email over 100 characters', { email: `${'a'.repeat(100)}@x.com` }],
      ['a bad role', { role: 'Owner' }],
      ['a blank first name', { firstName: '   ' }],
      ['an empty last name', { lastName: '' }],
      ['a first name of null', { firstName: null }],
      ['a last name over 50 characters', { lastName: 'a'.repeat(51) }],
      ['a position over 50 characters', { position: 'a'.repeat(51) }],
      ['a bad date', { hireDate: '15/01/2026' }],
      ['a date that does not exist', { hireDate: '2026-02-30' }],
      ['a date with a time', { hireDate: '2026-01-15T10:00:00Z' }],
    ])('answers 400 for %s', async (_case, body) => {
      const before = await findUser(sara.userId);

      const res = await patch(sara.userId, body);

      expect(res.status).toBe(400);
      expect(await findUser(sara.userId)).toEqual(before);
    });

    it('answers 400 when the HR Admin changes their own role', async () => {
      const res = await patch(userIds[Role.HRAdmin], {
        role: Role.Employee,
        position: 'Changed',
      });

      expect(res.status).toBe(400);
      expect(messageOf(res)).toBe('You cannot change your own role');
      expect((await findUser(userIds[Role.HRAdmin])).role).toBe(Role.HRAdmin);
      expect((await findProfile(userIds[Role.HRAdmin])).position).toBe(
        'HR Administrator',
      );
    });

    it('lets the HR Admin edit their own data when the role stays', async () => {
      const res = await patch(userIds[Role.HRAdmin], {
        role: Role.HRAdmin,
        position: 'HR Administrator',
      });
      expect(res.status).toBe(200);
      expect(bodyOf<EmployeeResponse>(res).role).toBe(Role.HRAdmin);
    });

    it('rolls the users row back when the profile cannot be updated', async () => {
      const spy = jest
        .spyOn(app.get(EmployeesRepository), 'updateProfile')
        .mockImplementationOnce(async (transaction) => {
          // A real database error: the profile has no user.
          await transaction.insert(EmployeeProfile, {
            userId: UNKNOWN_ID,
            departmentId: sara.departmentId,
            managerId: userIds[Role.Manager],
          });
        });

      const res = await patch(sara.userId, {
        firstName: 'Rolled',
        position: 'Back',
      });
      spy.mockRestore();

      expect(res.status).toBe(500);
      expect((await findUser(sara.userId)).firstName).toBe('Sarah');
      expect((await findProfile(sara.userId)).position).toBe('Auditor');
    });
  });

  describe.each([
    ['GET', '/api/employees'],
    ['GET', '/api/employees/1'],
    ['PATCH', '/api/employees/1'],
  ])('access to %s %s', (method, path) => {
    const call = (token?: string) =>
      send(
        method === 'GET' ? 'get' : 'patch',
        path,
        token,
        method === 'PATCH' ? { firstName: 'Blocked' } : undefined,
      );

    it('answers 401 without a token', async () => {
      expect((await call()).status).toBe(401);
    });

    it.each([Role.Employee, Role.Manager])(
      'answers 403 for %s',
      async (role) => {
        expect((await call(tokens[role])).status).toBe(403);
      },
    );
  });

  it('never changed an employee through a blocked request', async () => {
    const names = (await dataSource.manager.find(User)).map(
      (user) => user.firstName,
    );
    expect(names).not.toContain('Blocked');
  });
});
