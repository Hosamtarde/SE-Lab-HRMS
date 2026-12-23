import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Role } from '../common/enums/role.enum';
import { AuthenticatedUser } from './auth.types';
import { hasRequiredRole } from './role-hierarchy';
import { ROLES_KEY } from './roles.decorator';

// Runs after JwtAuthGuard, which sets request.user.
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<Role[] | undefined>(
      ROLES_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (!requiredRoles) {
      return true;
    }

    const { user } = context
      .switchToHttp()
      .getRequest<{ user?: AuthenticatedUser }>();
    if (
      !user ||
      !requiredRoles.some((role) => hasRequiredRole(user.role, role))
    ) {
      throw new ForbiddenException(
        'Your role does not have permission to perform this action',
      );
    }
    return true;
  }
}
