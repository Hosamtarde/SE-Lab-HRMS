import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { App } from '../App';
import { AuthProvider } from '../auth/AuthContext';
import { LandingPage } from './LandingPage';

const LANDING_TITLE = 'Human resources management in one place.';

function storeSession() {
  localStorage.setItem('token', 'abc123');
  localStorage.setItem(
    'user',
    JSON.stringify({
      userId: 1,
      firstName: 'Sara',
      lastName: 'Ahmad',
      email: 'sara@company.com',
      role: 'Employee',
    }),
  );
}

function renderApp(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
}

describe('Landing page', () => {
  it('is shown at "/" to a signed-out visitor, with one h1 and Sign in links to /login', () => {
    renderApp('/');

    const headings = screen.getAllByRole('heading', { level: 1 });
    expect(headings).toHaveLength(1);
    expect(headings[0].textContent).toBe(LANDING_TITLE);

    const header = screen.getByRole('banner');
    const headerLink = within(header).getByRole('link', { name: 'Sign in' });
    expect(headerLink.getAttribute('href')).toBe('/login');
    for (const link of screen.getAllByRole('link', { name: 'Sign in' })) {
      expect(link.getAttribute('href')).toBe('/login');
    }
    expect(screen.queryByRole('navigation', { name: 'Main navigation' })).toBeNull();
  });

  it('is not shown at "/" to a signed-in user, who sees the dashboard instead', () => {
    storeSession();
    renderApp('/');

    screen.getByRole('heading', { level: 1, name: /^Good (morning|afternoon|evening), / });
    expect(screen.getByRole('link', { name: 'Dashboard' }).getAttribute('aria-current')).toBe(
      'page',
    );
    screen.getByRole('navigation', { name: 'Main navigation' });
    expect(screen.queryByRole('heading', { name: LANDING_TITLE })).toBeNull();
  });

  it('shows an Open dashboard button that goes to "/" when the user is signed in', () => {
    storeSession();
    render(
      <MemoryRouter>
        <AuthProvider>
          <LandingPage />
        </AuthProvider>
      </MemoryRouter>,
    );

    const header = screen.getByRole('banner');
    const button = within(header).getByRole('link', { name: 'Open dashboard' });
    expect(button.getAttribute('href')).toBe('/');
    expect(within(header).queryByRole('link', { name: 'Sign in' })).toBeNull();
  });

  it('still sends signed-out visitors of a protected page to the login page', () => {
    renderApp('/employees/new');

    screen.getByRole('heading', { level: 1, name: 'Welcome back' });
  });
});
