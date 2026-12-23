import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import type { Role } from '../auth/AuthContext';

function signIn(role: Role) {
  localStorage.setItem('token', 'abc123');
  localStorage.setItem(
    'user',
    JSON.stringify({ userId: 1, firstName: 'Sara', lastName: 'Ahmad', email: 'sara@company.com', role }),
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
    // The top bar reads the unread count; the pages are not under test here.
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{"count":0}', { status: 200 })));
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
  ])('shows %s the access denied page on %s', (role, path) => {
    signIn(role);
    renderAt(path);

    screen.getByText('Access denied');
  });

  it('shows the not found page for an unknown address', () => {
    signIn('Employee');
    renderAt('/payroll');

    screen.getByText('Page not found');
    expect(screen.getByRole('link', { name: 'Back to dashboard' }).getAttribute('href')).toBe('/');
  });
});

describe('User menu', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{"count":0}', { status: 200 })));
  });

  it('closes when the user clicks outside it and stays open on a click inside', () => {
    signIn('Employee');
    renderAt('/payroll');
    fireEvent.click(screen.getByRole('button', { name: 'User menu' }));
    const logout = screen.getByRole('button', { name: 'Logout' });

    fireEvent.pointerDown(logout.parentElement!);
    screen.getByRole('button', { name: 'Logout' });

    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole('button', { name: 'Logout' })).toBeNull();
  });
});
