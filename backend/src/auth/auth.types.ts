import { Role } from '../common/enums/role.enum';

export interface JwtPayload {
  sub: number;
  role: Role;
}

// Set as request.user on every route protected by JwtAuthGuard.
export interface AuthenticatedUser {
  userId: number;
  role: Role;
}

export interface LoginResponse {
  token: string;
  user: {
    userId: number;
    firstName: string;
    lastName: string;
    email: string;
    role: Role;
  };
}
