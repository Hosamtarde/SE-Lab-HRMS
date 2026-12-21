import { describe, expect, it } from 'vitest';
import type { Role } from '../auth/AuthContext';
import { navItemsFor } from './nav';

const labelsFor = (role: Role) => navItemsFor(role).map((item) => item.label);

describe('navItemsFor', () => {
  it('gives the HR Admin every link', () => {
    expect(labelsFor('HR Admin')).toEqual(['Dashboard', 'Attendance', 'Requests', 'Employees']);
  });

  it.each<Role>(['Manager', 'Employee'])('hides HR Admin links from %s', (role) => {
    expect(labelsFor(role)).toEqual(['Dashboard', 'Attendance', 'Requests']);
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
    });
  });
});
