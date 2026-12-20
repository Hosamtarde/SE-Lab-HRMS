import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { App } from '../App';

function renderHome() {
  render(
    <MemoryRouter>
      <App />
    </MemoryRouter>,
  );
}

function storeUser(role: string) {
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

describe('Layout header', () => {
  it('shows no user or Logout button when logged out', () => {
    renderHome();

    expect(screen.queryByText(/logged in as/)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Logout' })).toBeNull();
  });

  it('logs out and opens the login page', () => {
    storeUser('Manager');
    renderHome();
    screen.getByText('logged in as Sara (Manager)');

    fireEvent.click(screen.getByRole('button', { name: 'Logout' }));

    screen.getByRole('heading', { name: 'Log in' });
    expect(screen.queryByText(/logged in as/)).toBeNull();
    expect(localStorage.getItem('token')).toBeNull();
    expect(localStorage.getItem('user')).toBeNull();
  });
});

describe('Layout navigation', () => {
  it('shows the Add employee link to the HR Admin', () => {
    storeUser('HR Admin');
    renderHome();

    const link = screen.getByRole('link', { name: 'Add employee' });
    expect(link.getAttribute('href')).toBe('/employees/new');
  });

  it.each(['Manager', 'Employee'])('hides the Add employee link from %s', (role) => {
    storeUser(role);
    renderHome();

    screen.getByRole('link', { name: 'Home' });
    expect(screen.queryByRole('link', { name: 'Add employee' })).toBeNull();
  });

  it('hides the Add employee link when logged out', () => {
    renderHome();

    expect(screen.queryByRole('link', { name: 'Add employee' })).toBeNull();
  });
});
