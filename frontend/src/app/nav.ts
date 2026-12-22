import type { Role } from '../auth/AuthContext';
import { hasRequiredRole } from '../auth/roleHierarchy';

export interface NavItem {
  label: string;
  to: string;
  // Lowest role that sees the link; higher roles see it too.
  minRole: Role;
  // Marks the link as current only on its exact path, not on the pages below it.
  end?: boolean;
}

// The only list of links in the top navigation. Add a page's link here.
export const NAV_ITEMS: NavItem[] = [
  { label: 'Dashboard', to: '/', minRole: 'Employee' },
  { label: 'Attendance', to: '/attendance', minRole: 'Employee' },
  // "/requests/pending" has its own link, so "Requests" is current only on "/requests".
  { label: 'Requests', to: '/requests', minRole: 'Employee', end: true },
  { label: 'Pending Requests', to: '/requests/pending', minRole: 'Manager' },
  // "Add employee" is opened from the Employees page.
  { label: 'Employees', to: '/employees', minRole: 'HR Admin' },
  // Shows the unread count next to the label (see Layout).
  { label: 'Notifications', to: '/notifications', minRole: 'Employee' },
];

export function navItemsFor(role: Role): NavItem[] {
  return NAV_ITEMS.filter((item) => hasRequiredRole(role, item.minRole));
}
