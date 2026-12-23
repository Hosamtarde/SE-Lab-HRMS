import { Role } from '../../common/enums/role.enum';
import { LoginResponse } from '../auth.types';

// Documentation of LoginResponse; the service still returns the interface.

type LoginUser = LoginResponse['user'];

export class LoginUserDto implements LoginUser {
  userId: number;
  firstName: string;
  lastName: string;
  email: string;
  role: Role;
}

export class LoginResponseDto implements LoginResponse {
  /** JWT, sent as "Authorization: Bearer <token>" on every protected route */
  token: string;
  user: LoginUserDto;
}
