import { describe, expect, it } from 'vitest';
import type { Role } from '../auth/AuthContext';
import { isActivePath, navItemsFor } from './nav';

const labelsFor = (role: Role) => navItemsFor(role).map((item) => item.label);
const pathsFor = (role: Role) => navItemsFor(role).map((item) => item.to);

describe('navItemsFor', () => {
  it('gives the HR Admin every link', () => {
    expect(labelsFor('HR Admin')).toEqual([
      'Dashboard',
      'Attendance',
      'Requests',
      'Pending Requests',
      'Employees',
      'Payroll',
    ]);
  });

  it('hides HR Admin links from Manager', () => {
    expect(labelsFor('Manager')).toEqual([
      'Dashboard',
      'Attendance',
      'Requests',
      'Pending Requests',
      'My payslips',
    ]);
  });

  it('hides Manager and HR Admin links from Employee', () => {
    expect(labelsFor('Employee')).toEqual(['Dashboard', 'Attendance', 'Requests', 'My payslips']);
  });

  it.each<Role>(['Manager', 'HR Admin'])('gives %s the Pending Requests link', (role) => {
    expect(pathsFor(role)).toContain('/requests/pending');
  });

  it('hides the Pending Requests link from Employee', () => {
    expect(pathsFor('Employee')).not.toContain('/requests/pending');
  });

  it.each<Role>(['Employee', 'Manager', 'HR Admin'])(
    'gives %s the Dashboard, Attendance and Requests links with an icon',
    (role) => {
      const items = navItemsFor(role).slice(0, 3);
      expect(items.map((item) => item.to)).toEqual(['/', '/attendance', '/requests']);
      items.forEach((item) => expect(item.icon).toBeTruthy());
    },
  );

  it('marks Dashboard and Requests as current only on their own path', () => {
    const items = navItemsFor('HR Admin');
    expect(items.filter((item) => item.end).map((item) => item.to)).toEqual(['/', '/requests']);
  });

  it.each<Role>(['Employee', 'Manager', 'HR Admin'])(
    'has no Notifications link for %s, the bell opens notifications',
    (role) => {
      expect(pathsFor(role)).not.toContain('/notifications');
    },
  );

  it('gives the HR Admin the payroll management link and the others My payslips', () => {
    expect(pathsFor('HR Admin')).toContain('/payroll');
    expect(pathsFor('HR Admin')).not.toContain('/payroll/me');
    expect(pathsFor('Manager')).not.toContain('/payroll');
    expect(pathsFor('Employee')).toContain('/payroll/me');
  });
});

describe('isActivePath', () => {
  const item = (label: string) =>
    navItemsFor('HR Admin')
      .concat(navItemsFor('Employee'))
      .find((entry) => entry.label === label)!;

  it.each<[string, string, boolean]>([
    ['Dashboard', '/', true],
    ['Dashboard', '/attendance', false],
    ['Requests', '/requests', true],
    ['Requests', '/requests/pending', false],
    ['Pending Requests', '/requests/pending', true],
    ['Employees', '/employees/2/edit', true],
    ['Employees', '/employeesx', false],
    ['Payroll', '/payroll', true],
    ['Payroll', '/payroll/payslips/4', true],
    ['Payroll', '/payrolls', false],
    ['My payslips', '/payroll/me', true],
    ['My payslips', '/payroll/payslips/4', true],
    ['My payslips', '/requests', false],
  ])('marks %s as current on %s: %s', (label, pathname, active) => {
    expect(isActivePath(item(label), pathname)).toBe(active);
  });
});
