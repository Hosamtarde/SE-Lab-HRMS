import { describe, expect, it } from 'vitest';
import type { Role } from '../auth/AuthContext';
import { navItemsFor } from './nav';

const labelsFor = (role: Role) => navItemsFor(role).map((item) => item.label);

describe('navItemsFor', () => {
  it('gives the HR Admin every link', () => {
    expect(labelsFor('HR Admin')).toEqual(['Dashboard', 'Add employee']);
  });

  it.each<Role>(['Manager', 'Employee'])('hides HR Admin links from %s', (role) => {
    expect(labelsFor(role)).toEqual(['Dashboard']);
  });
});
