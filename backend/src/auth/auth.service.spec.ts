import { UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import * as bcrypt from 'bcrypt';
import { Role } from '../common/enums/role.enum';
import { User } from '../employees/entities/user.entity';
import { AuthService } from './auth.service';

const EMAIL = 'sara@company.com';
const PASSWORD = 'Secret@123';

describe('AuthService', () => {
  const repository = { findOneBy: jest.fn() };
  const jwtService = new JwtService({
    secret: 'unit-test-secret',
    signOptions: { expiresIn: '1h' },
  });
  let service: AuthService;
  let user: User;

  beforeEach(async () => {
    repository.findOneBy.mockReset();
    user = {
      userId: 12,
      firstName: 'Sara',
      lastName: 'Ahmad',
      email: EMAIL,
      password: await bcrypt.hash(PASSWORD, 4),
      role: Role.Employee,
      status: true,
      createdAt: new Date(),
    };

    const moduleRef = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: getRepositoryToken(User), useValue: repository },
        { provide: JwtService, useValue: jwtService },
      ],
    }).compile();
    service = moduleRef.get(AuthService);
  });

  async function loginError(email: string, password: string): Promise<unknown> {
    return service.login({ email, password }).catch((e: unknown) => e);
  }

  function expectGenericUnauthorized(error: unknown): void {
    expect(error).toBeInstanceOf(UnauthorizedException);
    expect((error as Error).message).toBe('Invalid email or password');
  }

  describe('login', () => {
    it('returns a token and the user without the password hash', async () => {
      repository.findOneBy.mockResolvedValue(user);

      const result = await service.login({ email: EMAIL, password: PASSWORD });

      expect(repository.findOneBy).toHaveBeenCalledWith({ email: EMAIL });
      expect(result.user).toEqual({
        userId: 12,
        firstName: 'Sara',
        lastName: 'Ahmad',
        email: EMAIL,
        role: Role.Employee,
      });
      const payload = await jwtService.verifyAsync<{
        iat: number;
        exp: number;
      }>(result.token);
      expect(payload).toEqual({
        sub: 12,
        role: Role.Employee,
        iat: expect.any(Number) as number,
        exp: expect.any(Number) as number,
      });
      expect(payload.exp - payload.iat).toBe(3600);
    });

    it('rejects a wrong password with 401', async () => {
      repository.findOneBy.mockResolvedValue(user);
      expectGenericUnauthorized(await loginError(EMAIL, 'wrong'));
    });

    it('rejects an unknown email with 401', async () => {
      repository.findOneBy.mockResolvedValue(null);
      expectGenericUnauthorized(
        await loginError('nobody@company.com', PASSWORD),
      );
    });

    it('rejects an inactive user with 401', async () => {
      repository.findOneBy.mockResolvedValue({ ...user, status: false });
      expectGenericUnauthorized(await loginError(EMAIL, PASSWORD));
    });
  });

  describe('findActiveUser', () => {
    it('returns the id and role of an active user', async () => {
      repository.findOneBy.mockResolvedValue(user);

      await expect(service.findActiveUser(12)).resolves.toEqual({
        userId: 12,
        role: Role.Employee,
      });
      expect(repository.findOneBy).toHaveBeenCalledWith({
        userId: 12,
        status: true,
      });
    });

    it('returns null when no active user is found', async () => {
      repository.findOneBy.mockResolvedValue(null);
      await expect(service.findActiveUser(12)).resolves.toBeNull();
    });
  });
});
