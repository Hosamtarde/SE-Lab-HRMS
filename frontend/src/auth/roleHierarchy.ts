import type { Role } from './AuthContext';

// BR-02: Employee < Manager < HR Admin, the same rule as in the backend.
const ROLE_LEVEL: Record<Role, number> = {
  Employee: 1,
  Manager: 2,
  'HR Admin': 3,
};

export function hasRequiredRole(userRole: Role, requiredRole: Role): boolean {
  return ROLE_LEVEL[userRole] >= ROLE_LEVEL[requiredRole];
}
