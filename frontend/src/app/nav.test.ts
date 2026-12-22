import { describe, expect, it } from 'vitest';
import type { Role } from '../auth/AuthContext';
import { navItemsFor } from './nav';

const labelsFor = (role: Role) => navItemsFor(role).map((item) => item.label);

describe('navItemsFor', () => {
  it('gives the HR Admin every link', () => {
    expect(labelsFor('HR Admin')).toEqual([
      'Dashboard',
      'Attendance',
      'Requests',
      'Pending Requests',
      'Employees',
      'Notifications',
    ]);
  });

  it('hides HR Admin links from Manager', () => {
    expect(labelsFor('Manager')).toEqual([
      'Dashboard',
      'Attendance',
      'Requests',
      'Pending Requests',
      'Notifications',
    ]);
  });

  it('hides Manager and HR Admin links from Employee', () => {
    expect(labelsFor('Employee')).toEqual(['Dashboard', 'Attendance', 'Requests', 'Notifications']);
  });

  it.each<Role>(['Manager', 'HR Admin'])('gives %s the Pending Requests link', (role) => {
    expect(navItemsFor(role)).toContainEqual({
      label: 'Pending Requests',
      to: '/requests/pending',
      minRole: 'Manager',
    });
  });

  it('hides the Pending Requests link from Employee', () => {
    expect(navItemsFor('Employee').map((item) => item.to)).not.toContain('/requests/pending');
  });

  it.each<Role>(['Employee', 'Manager', 'HR Admin'])('gives %s the Attendance link', (role) => {
    expect(navItemsFor(role)).toContainEqual({
      label: 'Attendance',
      to: '/attendance',
      minRole: 'Employee',
    });
  });

  it.each<Role>(['Employee', 'Manager', 'HR Admin'])('gives %s the Requests link', (role) => {
    expect(navItemsFor(role)).toContainEqual({
      label: 'Requests',
      to: '/requests',
      minRole: 'Employee',
      end: true,
    });
  });

  it.each<Role>(['Employee', 'Manager', 'HR Admin'])('gives %s the Notifications link', (role) => {
    expect(navItemsFor(role)).toContainEqual({
      label: 'Notifications',
      to: '/notifications',
      minRole: 'Employee',
    });
  });
});
