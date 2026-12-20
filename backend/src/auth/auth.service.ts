import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcrypt';
import { Repository } from 'typeorm';
import { User } from '../employees/entities/user.entity';
import { AuthenticatedUser, JwtPayload, LoginResponse } from './auth.types';
import { LoginDto } from './dto/login.dto';

// Hash of a random value that was not kept. It is compared when the email is
// unknown, so the response time does not reveal which emails exist.
const UNKNOWN_USER_HASH =
  '$2b$10$1FCD6ChF45cPpJ7Zn96gfOKmnCAUjd1DoBndXOcpxO9Cqo8V8.3B6';

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(User)
    private readonly users: Repository<User>,
    private readonly jwtService: JwtService,
  ) {}

  async login({ email, password }: LoginDto): Promise<LoginResponse> {
    const user = await this.users.findOneBy({ email });
    const passwordMatches = await bcrypt.compare(
      password,
      user?.password ?? UNKNOWN_USER_HASH,
    );

    // BR-01: only active accounts log in. The message is the same in every case.
    if (!user || !passwordMatches || !user.status) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const payload: JwtPayload = { sub: user.userId, role: user.role };
    return {
      token: await this.jwtService.signAsync(payload),
      user: {
        userId: user.userId,
        firstName: user.firstName,
        lastName: user.lastName,
        email: user.email,
        role: user.role,
      },
    };
  }

  // Returns null when the user no longer exists or was deactivated.
  async findActiveUser(userId: number): Promise<AuthenticatedUser | null> {
    const user = await this.users.findOneBy({ userId, status: true });
    return user ? { userId: user.userId, role: user.role } : null;
  }
}
