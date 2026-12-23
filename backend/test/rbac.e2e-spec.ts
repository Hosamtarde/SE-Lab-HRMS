import { Controller, Get, INestApplication, UseGuards } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { LoginResponse } from '../src/auth/auth.types';
import { JwtAuthGuard } from '../src/auth/jwt-auth.guard';
import { Roles } from '../src/auth/roles.decorator';
import { RolesGuard } from '../src/auth/roles.guard';
import { Role } from '../src/common/enums/role.enum';
import {
  createAuthTestApp,
  TEST_ADMIN,
  TEST_EMPLOYEE,
  TEST_MANAGER,
} from './utils/auth-test-app';
import { bodyOf } from './utils/response-body';

// Exists only in tests, to check the guards on real routes.
@Controller('rbac-test')
@UseGuards(JwtAuthGuard, RolesGuard)
class RbacTestController {
  @Get('any')
  any() {
    return { ok: true };
  }

  @Get('employee')
  @Roles(Role.Employee)
  employee() {
    return { ok: true };
  }

  @Get('manager')
  @Roles(Role.Manager)
  manager() {
    return { ok: true };
  }

  @Get('hr-admin')
  @Roles(Role.HRAdmin)
  hrAdmin() {
    return { ok: true };
  }
}

describe('Role-based access control (e2e)', () => {
  let app: INestApplication<App>;
  const tokens = {} as Record<Role, string>;

  beforeAll(async () => {
    app = await createAuthTestApp([RbacTestController]);
    tokens[Role.Employee] = await login(TEST_EMPLOYEE);
    tokens[Role.Manager] = await login(TEST_MANAGER);
    tokens[Role.HRAdmin] = await login(TEST_ADMIN);
  }, 60000);

  afterAll(async () => {
    await app?.close();
  });

  async function login(credentials: object): Promise<string> {
    const res = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send(credentials)
      .expect(200);
    return bodyOf<LoginResponse>(res).token;
  }

  function get(route: string, token?: string) {
    const req = request(app.getHttpServer()).get(`/api/rbac-test/${route}`);
    return token ? req.set('Authorization', `Bearer ${token}`) : req;
  }

  it('answers 401 without a token', async () => {
    expect((await get('hr-admin')).status).toBe(401);
  });

  it('answers 401 for an invalid token', async () => {
    expect((await get('hr-admin', 'not-a-token')).status).toBe(401);
  });

  it.each([
    [Role.Employee, 'manager'],
    [Role.Employee, 'hr-admin'],
    [Role.Manager, 'hr-admin'],
  ])('answers 403 for %s on the %s route', async (role, route) => {
    const res = await get(route, tokens[role]);
    expect(res.status).toBe(403);
    expect(res.body).toEqual({
      statusCode: 403,
      message: 'Your role does not have permission to perform this action',
      error: 'Forbidden',
    });
  });

  it.each([
    [Role.Employee, 'any'],
    [Role.Employee, 'employee'],
    [Role.Manager, 'employee'],
    [Role.Manager, 'manager'],
    [Role.HRAdmin, 'manager'],
    [Role.HRAdmin, 'hr-admin'],
  ])('answers 200 for %s on the %s route', async (role, route) => {
    const res = await get(route, tokens[role]);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
  });
});
