import { INestApplication } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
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

describe('Employees (e2e)', () => {
  let app: INestApplication<App>;
  let dataSource: DataSource;
  let validBody: Record<string, unknown>;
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
      const res = await login(credentials).expect(200);
      tokens[role] = bodyOf<LoginResponse>(res).token;
      userIds[role] = bodyOf<LoginResponse>(res).user.userId;
    }

    const finance = await dataSource.manager.findOneByOrFail(Department, {
      departmentName: 'Finance',
    });
    validBody = {
      firstName: 'Sara',
      lastName: 'Ahmad',
      email: 'sara@company.com',
      password: 'Secret@123',
      role: Role.Employee,
      position: 'Accountant',
      hireDate: '2026-01-15',
      departmentId: finance.departmentId,
      managerId: userIds[Role.Manager],
    };
  }, 60000);

  afterAll(async () => {
    await app?.close();
  });

  function login({ email, password }: { email: string; password: string }) {
    return request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email, password });
  }

  function get(path: string, token?: string) {
    const req = request(app.getHttpServer()).get(path);
    return token ? req.set('Authorization', `Bearer ${token}`) : req;
  }

  function create(body: object, token?: string) {
    const req = request(app.getHttpServer()).post('/api/employees').send(body);
    return token ? req.set('Authorization', `Bearer ${token}`) : req;
  }

  function userExists(email: string): Promise<boolean> {
    return dataSource.manager.existsBy(User, { email });
  }

  describe('POST /api/employees', () => {
    it('creates both rows for the HR Admin, and the employee can log in', async () => {
      const res = await create(validBody, tokens[Role.HRAdmin]);

      expect(res.status).toBe(201);
      const { password, ...publicData } = validBody;
      expect(res.body).toEqual({
        ...publicData,
        userId: expect.any(Number) as number,
        status: true,
      });

      const { userId } = bodyOf<EmployeeResponse>(res);
      const user = await dataSource.manager.findOneByOrFail(User, { userId });
      expect(user.status).toBe(true);
      expect(await bcrypt.compare(String(password), user.password)).toBe(true);
      const profile = await dataSource.manager.findOneByOrFail(
        EmployeeProfile,
        { userId },
      );
      expect(profile).toMatchObject({
        position: 'Accountant',
        hireDate: '2026-01-15',
        departmentId: validBody.departmentId,
        managerId: validBody.managerId,
      });

      const loginRes = await login({
        email: 'sara@company.com',
        password: 'Secret@123',
      });
      expect(loginRes.status).toBe(200);
      expect(bodyOf<LoginResponse>(loginRes).user.userId).toBe(userId);
    });

    it('answers 409 for a duplicate email', async () => {
      const res = await create(
        { ...validBody, email: TEST_EMPLOYEE.email },
        tokens[Role.HRAdmin],
      );
      expect(res.status).toBe(409);
      expect(messageOf(res)).toBe('An employee with this email already exists');
    });

    it('answers 401 without a token', async () => {
      const email = 'no-token@company.com';
      expect((await create({ ...validBody, email })).status).toBe(401);
      expect(await userExists(email)).toBe(false);
    });

    it.each([Role.Employee, Role.Manager])(
      'answers 403 for %s',
      async (role) => {
        const email = 'forbidden@company.com';
        const res = await create({ ...validBody, email }, tokens[role]);
        expect(res.status).toBe(403);
        expect(await userExists(email)).toBe(false);
      },
    );

    it.each([
      ['a bad email', { email: 'not-an-email' }],
      ['a short password', { password: 'short12' }],
      ['a bad role', { role: 'Owner' }],
      ['a bad date', { hireDate: '15/01/2026' }],
      ['a date that does not exist', { hireDate: '2026-02-30' }],
      ['a date with a time', { hireDate: '2026-01-15T10:00:00Z' }],
      ['a blank first name', { firstName: '   ' }],
      ['a last name over 50 characters', { lastName: 'a'.repeat(51) }],
      ['a position over 50 characters', { position: 'a'.repeat(51) }],
      ['a missing department', { departmentId: undefined }],
      ['a missing manager', { managerId: undefined }],
      ['a department id of zero', { departmentId: 0 }],
      ['a manager id that is not a number', { managerId: 'abc' }],
    ])('answers 400 for %s', async (_case, change) => {
      const email = 'invalid@company.com';
      const res = await create(
        { ...validBody, email, ...change },
        tokens[Role.HRAdmin],
      );
      expect(res.status).toBe(400);
      expect(await userExists(email)).toBe(false);
    });

    it('answers 400 for a department that does not exist', async () => {
      const email = 'no-department@company.com';
      const res = await create(
        { ...validBody, email, departmentId: UNKNOWN_ID },
        tokens[Role.HRAdmin],
      );
      expect(res.status).toBe(400);
      expect(messageOf(res)).toBe('The selected department does not exist');
      expect(await userExists(email)).toBe(false);
    });

    it('answers 400 for a manager who is unknown, not a manager, or inactive', async () => {
      const inactive = await dataSource.manager.save(User, {
        firstName: 'Former',
        lastName: 'Manager',
        email: 'former@company.com',
        password: 'not-a-real-hash',
        role: Role.Manager,
        status: false,
      });

      const email = 'no-manager@company.com';
      for (const managerId of [
        UNKNOWN_ID,
        userIds[Role.Employee],
        inactive.userId,
      ]) {
        const res = await create(
          { ...validBody, email, managerId },
          tokens[Role.HRAdmin],
        );
        expect(res.status).toBe(400);
        expect(messageOf(res)).toBe(
          'The selected manager must be an active Manager or HR Admin',
        );
      }
      expect(await userExists(email)).toBe(false);
    });

    it('rolls the user back when the profile cannot be created', async () => {
      const email = 'rollback@company.com';
      let userInTransaction = false;
      const spy = jest
        .spyOn(app.get(EmployeesRepository), 'createProfile')
        .mockImplementationOnce(async (transaction) => {
          userInTransaction = await transaction.existsBy(User, { email });
          // A real database error: the profile has no user.
          await transaction.insert(EmployeeProfile, {
            userId: UNKNOWN_ID,
            departmentId: Number(validBody.departmentId),
            managerId: userIds[Role.Manager],
          });
        });

      const res = await create({ ...validBody, email }, tokens[Role.HRAdmin]);
      spy.mockRestore();

      expect(res.status).toBe(500);
      expect(userInTransaction).toBe(true);
      expect(await userExists(email)).toBe(false);
    });
  });

  describe('GET /api/departments', () => {
    it('returns the seeded departments sorted by name', async () => {
      const res = await get('/api/departments', tokens[Role.HRAdmin]);

      expect(res.status).toBe(200);
      expect(res.body).toEqual(
        ['Finance', 'Human Resources', 'Information Technology', 'Sales'].map(
          (departmentName) => ({
            departmentId: expect.any(Number) as number,
            departmentName,
          }),
        ),
      );
    });
  });

  describe('GET /api/employees/managers', () => {
    it('returns only active managers and HR Admins, sorted by name', async () => {
      await dataSource.manager.save(User, {
        firstName: 'Inactive',
        lastName: 'Manager',
        email: 'inactive@company.com',
        password: 'not-a-real-hash',
        role: Role.Manager,
        status: false,
      });

      const res = await get('/api/employees/managers', tokens[Role.HRAdmin]);

      expect(res.status).toBe(200);
      expect(res.body).toEqual([
        {
          userId: userIds[Role.HRAdmin],
          firstName: 'System',
          lastName: 'Admin',
          role: Role.HRAdmin,
        },
        {
          userId: userIds[Role.Manager],
          firstName: 'Team',
          lastName: 'Manager',
          role: Role.Manager,
        },
      ]);
    });
  });

  describe.each(['/api/departments', '/api/employees/managers'])(
    'access to GET %s',
    (path) => {
      it('answers 401 without a token', async () => {
        expect((await get(path)).status).toBe(401);
      });

      it.each([Role.Employee, Role.Manager])(
        'answers 403 for %s',
        async (role) => {
          expect((await get(path, tokens[role])).status).toBe(403);
        },
      );
    },
  );
});
