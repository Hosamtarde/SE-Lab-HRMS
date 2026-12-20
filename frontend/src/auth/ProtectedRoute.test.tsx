import { act, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { apiRequest } from '../api/client';
import { AuthProvider, type Role } from './AuthContext';
import { ProtectedRoute } from './ProtectedRoute';

function storeSession(role: Role) {
  localStorage.setItem('token', 'abc123');
  localStorage.setItem(
    'user',
    JSON.stringify({
      userId: 1,
      firstName: 'Test',
      lastName: 'User',
      email: 'test@example.com',
      role,
    }),
  );
}

function renderProtected(allowedRoles?: Role[]) {
  render(
    <MemoryRouter initialEntries={['/private']}>
      <AuthProvider>
        <Routes>
          <Route
            path="/private"
            element={
              <ProtectedRoute allowedRoles={allowedRoles}>
                <p>Private content</p>
              </ProtectedRoute>
            }
          />
          <Route path="/login" element={<p>Login</p>} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>,
  );
}

describe('ProtectedRoute', () => {
  it('redirects to /login when logged out', () => {
    renderProtected();

    expect(screen.queryByText('Private content')).toBeNull();
    screen.getByText('Login');
  });

  it('renders the children when logged in', () => {
    storeSession('Employee');
    renderProtected();

    screen.getByText('Private content');
  });

  it.each<[Role, Role]>([
    ['Employee', 'Employee'],
    ['Manager', 'Manager'],
    ['HR Admin', 'HR Admin'],
    ['Manager', 'Employee'],
    ['HR Admin', 'Employee'],
    ['HR Admin', 'Manager'],
  ])('lets %s open a page for %s', (role, allowedRole) => {
    storeSession(role);
    renderProtected([allowedRole]);

    screen.getByText('Private content');
  });

  it.each<[Role, Role]>([
    ['Employee', 'Manager'],
    ['Employee', 'HR Admin'],
    ['Manager', 'HR Admin'],
  ])('hides a page for %s when it needs %s', (role, allowedRole) => {
    storeSession(role);
    renderProtected([allowedRole]);

    expect(screen.queryByText('Private content')).toBeNull();
    screen.getByRole('alert');
  });

  it('redirects to /login after the API answers 401', async () => {
    storeSession('Employee');
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response('{"message":"Unauthorized"}', { status: 401 })),
    );
    renderProtected();

    await act(() => apiRequest('/example').catch(() => undefined));

    screen.getByText('Login');
    expect(localStorage.getItem('user')).toBeNull();
  });
});
