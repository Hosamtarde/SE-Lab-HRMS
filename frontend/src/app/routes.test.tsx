import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import type { Role } from '../auth/AuthContext';

function signIn(role: Role) {
  localStorage.setItem('token', 'abc123');
  localStorage.setItem(
    'user',
    JSON.stringify({
      userId: 1,
      firstName: 'Sara',
      lastName: 'Ahmad',
      email: 'sara@company.com',
      role,
    }),
  );
}

const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );

describe('App routes', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('{"count":0}', { status: 200 })),
    );
  });

  it.each([
    '/attendance',
    '/requests',
    '/requests/pending',
    '/notifications',
    '/employees',
    '/employees/new',
    '/employees/2/edit',
    '/employees/2/assignment',
    '/payroll',
    '/payroll/run',
    '/payroll/runs/2026-11',
    '/payroll/payslips',
    '/payroll/payslips/4',
    '/payroll/me',
  ])('sends a signed-out visitor of %s to the login page', (path) => {
    renderAt(path);

    screen.getByRole('heading', { name: 'Welcome back' });
  });

  it.each<[Role, string]>([
    ['Employee', '/requests/pending'],
    ['Employee', '/employees'],
    ['Employee', '/employees/2/assignment'],
    ['Manager', '/employees'],
    ['Manager', '/employees/new'],
    ['Manager', '/employees/2/edit'],
    ['Employee', '/payroll'],
    ['Employee', '/payroll/run'],
    ['Manager', '/payroll/runs/2026-11'],
    ['Manager', '/payroll/payslips'],
  ])('shows %s the access denied page on %s', (role, path) => {
    signIn(role);
    renderAt(path);

    screen.getByText('Access denied');
  });

  it('shows the not found page for an unknown address', () => {
    signIn('Employee');
    renderAt('/reports');

    screen.getByText('Page not found');
    expect(screen.getByRole('link', { name: 'Back to dashboard' }).getAttribute('href')).toBe('/');
  });
});

describe('Account menu', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('{"count":0}', { status: 200 })),
    );
  });

  it('closes when the user clicks outside it and stays open on a click inside', () => {
    signIn('Employee');
    renderAt('/reports');
    fireEvent.click(screen.getByRole('button', { name: 'Account menu' }));
    const signOut = screen.getByRole('menuitem', { name: 'Sign out' });

    fireEvent.pointerDown(signOut.parentElement!);
    screen.getByRole('menuitem', { name: 'Sign out' });

    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole('menuitem', { name: 'Sign out' })).toBeNull();
  });
});
