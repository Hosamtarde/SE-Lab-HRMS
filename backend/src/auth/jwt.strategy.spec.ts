import { UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Role } from '../common/enums/role.enum';
import { AuthService } from './auth.service';
import { JwtStrategy } from './jwt.strategy';

describe('JwtStrategy', () => {
  const authService = { findActiveUser: jest.fn() };
  function strategy(): JwtStrategy {
    return new JwtStrategy(
      new ConfigService({ JWT_SECRET: 'unit-test-secret' }),
      authService as unknown as AuthService,
    );
  }

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('returns the user read from the database, not the role of the token', async () => {
    // The token still says Employee, the database already says Manager.
    authService.findActiveUser.mockResolvedValue({
      userId: 12,
      role: Role.Manager,
    });

    await expect(
      strategy().validate({ sub: 12, role: Role.Employee }),
    ).resolves.toEqual({ userId: 12, role: Role.Manager });
    expect(authService.findActiveUser).toHaveBeenCalledWith(12);
  });

  it('rejects a valid token of a deactivated or deleted user with 401', async () => {
    authService.findActiveUser.mockResolvedValue(null);

    await expect(
      strategy().validate({ sub: 12, role: Role.Employee }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });
});
