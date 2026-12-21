import type { Role } from '../auth/AuthContext';

// The same rules as in the backend DTOs for creating and updating an employee.
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export const ROLES: Role[] = ['Employee', 'Manager', 'HR Admin'];

export function textError(label: string, value: string): string | undefined {
  if (!value.trim()) {
    return `${label} is required.`;
  }
  if (value.trim().length > 50) {
    return `${label} must be at most 50 characters.`;
  }
  return undefined;
}

export function emailError(email: string): string | undefined {
  if (!email) {
    return 'Email is required.';
  }
  if (!EMAIL_PATTERN.test(email)) {
    return 'Enter a valid email address.';
  }
  if (email.length > 100) {
    return 'Email must be at most 100 characters.';
  }
  return undefined;
}

export function roleError(role: string): string | undefined {
  return role ? undefined : 'Role is required.';
}

export function hireDateError(hireDate: string): string | undefined {
  return DATE_PATTERN.test(hireDate) ? undefined : 'Enter a valid hire date.';
}
