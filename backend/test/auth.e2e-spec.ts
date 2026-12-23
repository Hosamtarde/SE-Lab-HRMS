import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import request from 'supertest';
import { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { LoginResponse } from '../src/auth/auth.types';
import { Role } from '../src/common/enums/role.enum';
import { User } from '../src/employees/entities/user.entity';
import {
  createAuthTestApp,
  TEST_ADMIN,
  TEST_EMPLOYEE,
  TEST_MANAGER,
} from './utils/auth-test-app';
import { bodyOf } from './utils/response-body';

const INVALID_LOGIN = {
  statusCode: 401,
  message: 'Invalid email or password',
  error: 'Unauthorized',
};

describe('Authentication (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    app = await createAuthTestApp();
  }, 60000);

  afterAll(async () => {
    await app?.close();
  });

  function login(body: object) {
    return request(app.getHttpServer()).post('/api/auth/login').send(body);
  }

  function getProtected(token?: string) {
    const req = request(app.getHttpServer()).get('/api/protected-test');
    return token ? req.set('Authorization', `Bearer ${token}`) : req;
  }

  async function deactivate(email: string): Promise<void> {
    await app
      .get(DataSource)
      .getRepository(User)
      .update({ email }, { status: false });
  }

  describe('POST /api/auth/login', () => {
    it('logs in the seeded HR Admin with a valid JWT', async () => {
      const res = await login(TEST_ADMIN);

      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        token: expect.any(String) as string,
        user: {
          userId: expect.any(Number) as number,
          firstName: 'System',
          lastName: 'Admin',
          email: TEST_ADMIN.email,
          role: Role.HRAdmin,
        },
      });
      const payload = await new JwtService().verifyAsync<object>(
        bodyOf<LoginResponse>(res).token,
        {
          secret: process.env.JWT_SECRET,
        },
      );
      expect(payload).toEqual({
        sub: bodyOf<LoginResponse>(res).user.userId,
        role: Role.HRAdmin,
        iat: expect.any(Number) as number,
        exp: expect.any(Number) as number,
      });
    });

    it('answers 401 for a wrong password', async () => {
      const res = await login({ ...TEST_ADMIN, password: 'wrong' });
      expect(res.status).toBe(401);
      expect(res.body).toEqual(INVALID_LOGIN);
    });

    it('answers 401 for an unknown email', async () => {
      const res = await login({ ...TEST_ADMIN, email: 'nobody@hrms.local' });
      expect(res.status).toBe(401);
      expect(res.body).toEqual(INVALID_LOGIN);
    });

    it('answers 401 for an inactive user', async () => {
      await deactivate(TEST_EMPLOYEE.email);

      const res = await login(TEST_EMPLOYEE);
      expect(res.status).toBe(401);
      expect(res.body).toEqual(INVALID_LOGIN);
    });

    it.each([
      ['an invalid email', { email: 'not-an-email', password: 'x' }],
      ['an empty password', { email: TEST_ADMIN.email, password: '' }],
      ['an empty body', {}],
    ])('answers 400 for %s', async (_case, body) => {
      const res = await login(body);
      expect(res.status).toBe(400);
    });
  });

  describe('JwtAuthGuard', () => {
    it('answers 401 without a token', async () => {
      const res = await getProtected();
      expect(res.status).toBe(401);
    });

    it('answers 401 for a token signed with another secret', async () => {
      const token = await new JwtService().signAsync(
        { sub: 1, role: Role.HRAdmin },
        { secret: 'another-secret' },
      );
      const res = await getProtected(token);
      expect(res.status).toBe(401);
    });

    it('answers 200 with the token from the login', async () => {
      const body = bodyOf<LoginResponse>(await login(TEST_ADMIN));

      const res = await getProtected(body.token);
      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        userId: body.user.userId,
        role: Role.HRAdmin,
      });
    });

    it('rejects the token of a user who became inactive', async () => {
      const body = bodyOf<LoginResponse>(await login(TEST_MANAGER));
      expect((await getProtected(body.token)).status).toBe(200);

      await deactivate(TEST_MANAGER.email);
      expect((await getProtected(body.token)).status).toBe(401);
    });
  });
});
