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

describe('Layout header', () => {
  it('shows no user or Logout button when logged out', () => {
    renderHome();

    expect(screen.queryByText(/logged in as/)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Logout' })).toBeNull();
  });

  it('logs out and opens the login page', () => {
    localStorage.setItem('token', 'abc123');
    localStorage.setItem(
      'user',
      JSON.stringify({
        userId: 1,
        firstName: 'Sara',
        lastName: 'Ahmad',
        email: 'sara@company.com',
        role: 'Manager',
      }),
    );
    renderHome();
    screen.getByText('logged in as Sara (Manager)');

    fireEvent.click(screen.getByRole('button', { name: 'Logout' }));

    screen.getByRole('heading', { name: 'Log in' });
    expect(screen.queryByText(/logged in as/)).toBeNull();
    expect(localStorage.getItem('token')).toBeNull();
    expect(localStorage.getItem('user')).toBeNull();
  });
});
