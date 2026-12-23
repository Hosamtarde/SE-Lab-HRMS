import { act, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { UNAUTHORIZED_EVENT } from '../api/client';
import { AuthProvider, type AuthUser } from './AuthContext';
import { useAuth } from './useAuth';

const SARA: AuthUser = {
  userId: 12,
  firstName: 'Sara',
  lastName: 'Ahmad',
  email: 'sara@company.com',
  role: 'Employee',
};

function Probe() {
  const { isAuthenticated, user, token, login, logout } = useAuth();
  return (
    <div>
      <p>{isAuthenticated ? `signed in as ${user?.firstName} with ${token}` : 'signed out'}</p>
      <button type="button" onClick={() => login('new-token', SARA)}>
        login
      </button>
      <button type="button" onClick={logout}>
        logout
      </button>
    </div>
  );
}

const renderProbe = () =>
  render(
    <AuthProvider>
      <Probe />
    </AuthProvider>,
  );

describe('AuthProvider', () => {
  it('restores the stored session', () => {
    localStorage.setItem('token', 'stored');
    localStorage.setItem('user', JSON.stringify(SARA));

    renderProbe();

    screen.getByText('signed in as Sara with stored');
  });

  it.each([
    ['a token without a user', 'stored', null],
    ['a user without a token', null, JSON.stringify(SARA)],
    ['a user that is not JSON', 'stored', '{broken'],
    ['a user that is null', 'stored', 'null'],
  ])('starts signed out with %s', (_, token, user) => {
    if (token) localStorage.setItem('token', token);
    if (user) localStorage.setItem('user', user);

    renderProbe();

    screen.getByText('signed out');
  });

  it('stores the session on login and removes it on logout', () => {
    renderProbe();

    act(() => screen.getByRole('button', { name: 'login' }).click());
    screen.getByText('signed in as Sara with new-token');
    expect(localStorage.getItem('token')).toBe('new-token');
    expect(JSON.parse(localStorage.getItem('user')!)).toEqual(SARA);

    act(() => screen.getByRole('button', { name: 'logout' }).click());
    screen.getByText('signed out');
    expect(localStorage.getItem('token')).toBeNull();
    expect(localStorage.getItem('user')).toBeNull();
  });

  it('signs out when the API client reports a 401', () => {
    localStorage.setItem('token', 'stored');
    localStorage.setItem('user', JSON.stringify(SARA));
    renderProbe();

    act(() => {
      window.dispatchEvent(new Event(UNAUTHORIZED_EVENT));
    });

    screen.getByText('signed out');
    expect(localStorage.getItem('user')).toBeNull();
  });
});

describe('useAuth', () => {
  it('fails clearly outside the provider', () => {
    // React logs the error of the failed render; it is expected here.
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    expect(() => render(<Probe />)).toThrow('useAuth must be used inside AuthProvider');
    consoleError.mockRestore();
  });
});
