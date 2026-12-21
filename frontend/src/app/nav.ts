import type { Role } from '../auth/AuthContext';
import { hasRequiredRole } from '../auth/roleHierarchy';

export interface NavItem {
  label: string;
  to: string;
  // Lowest role that sees the link; higher roles see it too.
  minRole: Role;
}

// The only list of links in the top navigation. Add a page's link here.
export const NAV_ITEMS: NavItem[] = [
  { label: 'Dashboard', to: '/', minRole: 'Employee' },
  { label: 'Attendance', to: '/attendance', minRole: 'Employee' },
  { label: 'Requests', to: '/requests', minRole: 'Employee' },
  // "Add employee" is opened from the Employees page.
  { label: 'Employees', to: '/employees', minRole: 'HR Admin' },
];

export function navItemsFor(role: Role): NavItem[] {
  return NAV_ITEMS.filter((item) => hasRequiredRole(role, item.minRole));
}
