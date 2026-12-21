import { fireEvent, render, screen, within } from '@testing-library/react';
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

    expect(screen.queryByRole('button', { name: 'User menu' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Logout' })).toBeNull();
  });

  it('logs out and opens the login page', () => {
    storeUser('Manager');
    renderHome();
    const userMenu = screen.getByRole('button', { name: 'User menu' });
    within(userMenu).getByText('Sara Ahmad');
    within(userMenu).getByText('Manager');

    fireEvent.click(userMenu);
    fireEvent.click(screen.getByRole('button', { name: 'Logout' }));

    screen.getByRole('heading', { name: 'Welcome back' });
    expect(screen.queryByRole('button', { name: 'User menu' })).toBeNull();
    expect(localStorage.getItem('token')).toBeNull();
    expect(localStorage.getItem('user')).toBeNull();
  });
});

describe('Layout navigation', () => {
  it('shows the Employees link to the HR Admin', () => {
    storeUser('HR Admin');
    renderHome();

    const link = screen.getByRole('link', { name: 'Employees' });
    expect(link.getAttribute('href')).toBe('/employees');
  });

  it.each(['Manager', 'Employee'])('hides the Employees link from %s', (role) => {
    storeUser(role);
    renderHome();

    screen.getByRole('link', { name: 'Dashboard' });
    expect(screen.queryByRole('link', { name: 'Employees' })).toBeNull();
  });

  it('hides the Employees link when logged out', () => {
    renderHome();

    expect(screen.queryByRole('link', { name: 'Employees' })).toBeNull();
  });
});
