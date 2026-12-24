import {
  Banknote,
  CalendarCheck2,
  ClipboardCheck,
  FileText,
  LayoutGrid,
  Users,
  type LucideIcon,
} from 'lucide-react';
import type { Role } from '../auth/AuthContext';
import { hasRequiredRole } from '../auth/roleHierarchy';

export interface NavItem {
  label: string;
  to: string;
  icon: LucideIcon;
  minRole: Role;
  maxRole?: Role;
  end?: boolean;
  activeFor?: string;
}

export const NAV_ITEMS: NavItem[] = [
  { label: 'Dashboard', to: '/', icon: LayoutGrid, minRole: 'Employee', end: true },
  { label: 'Attendance', to: '/attendance', icon: CalendarCheck2, minRole: 'Employee' },
  { label: 'Requests', to: '/requests', icon: FileText, minRole: 'Employee', end: true },
  { label: 'Pending Requests', to: '/requests/pending', icon: ClipboardCheck, minRole: 'Manager' },
  { label: 'Employees', to: '/employees', icon: Users, minRole: 'HR Admin' },
  { label: 'Payroll', to: '/payroll', icon: Banknote, minRole: 'HR Admin' },
  {
    label: 'My payslips',
    to: '/payroll/me',
    icon: Banknote,
    minRole: 'Employee',
    maxRole: 'Manager',
    activeFor: '/payroll',
  },
];

export function navItemsFor(role: Role): NavItem[] {
  return NAV_ITEMS.filter(
    (item) =>
      hasRequiredRole(role, item.minRole) && (!item.maxRole || hasRequiredRole(item.maxRole, role)),
  );
}

export function isActivePath(item: NavItem, pathname: string): boolean {
  const base = item.activeFor ?? item.to;
  if (item.end || base === '/') {
    return pathname === base;
  }
  return pathname === base || pathname.startsWith(`${base}/`);
}
