import { Role } from '../common/enums/role.enum';

// BR-02: Employee < Manager < HR Admin. A higher role can do everything a lower one can.
const ROLE_LEVEL: Record<Role, number> = {
  [Role.Employee]: 1,
  [Role.Manager]: 2,
  [Role.HRAdmin]: 3,
};

export function hasRequiredRole(userRole: Role, requiredRole: Role): boolean {
  return ROLE_LEVEL[userRole] >= ROLE_LEVEL[requiredRole];
}
