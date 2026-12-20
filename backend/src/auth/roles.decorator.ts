import { SetMetadata } from '@nestjs/common';
import { Role } from '../common/enums/role.enum';

export const ROLES_KEY = 'roles';

// Lowest role(s) that may use a route or a whole controller; higher roles are
// allowed too. Roles on a handler replace the roles on its controller.
//
//   @UseGuards(JwtAuthGuard, RolesGuard)
//   @Roles(Role.HRAdmin)
//
// Keep this guard order: RolesGuard needs the user that JwtAuthGuard sets.
export const Roles = (...roles: [Role, ...Role[]]) =>
  SetMetadata(ROLES_KEY, roles);
