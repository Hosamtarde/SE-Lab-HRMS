import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { App } from '../../App';
import type { Role } from '../../auth/AuthContext';

function renderApp(role: Role, path = '/') {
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
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
}

const mainNav = () => screen.getByRole('navigation', { name: 'Main navigation' });
const linkNames = (nav: HTMLElement) =>
  within(nav)
    .getAllByRole('link')
    .map((link) => link.textContent);

describe('Top navigation', () => {
  it('shows the HR Admin the Dashboard, Attendance, Requests, Pending Requests and Employees links', () => {
    renderApp('HR Admin');

    expect(linkNames(mainNav())).toEqual([
      'Dashboard',
      'Attendance',
      'Requests',
      'Pending Requests',
      'Employees',
    ]);
  });

  it('shows the Manager the Dashboard, Attendance, Requests and Pending Requests links', () => {
    renderApp('Manager');

    expect(linkNames(mainNav())).toEqual(['Dashboard', 'Attendance', 'Requests', 'Pending Requests']);
  });

  it('shows the Employee the Dashboard, Attendance and Requests links', () => {
    renderApp('Employee');

    expect(linkNames(mainNav())).toEqual(['Dashboard', 'Attendance', 'Requests']);
    expect(within(mainNav()).queryByRole('link', { name: 'Pending Requests' })).toBeNull();
  });

  it.each<Role>(['Manager', 'HR Admin'])('links %s to the pending requests page', (role) => {
    renderApp(role);

    const link = within(mainNav()).getByRole('link', { name: 'Pending Requests' });
    expect(link.getAttribute('href')).toBe('/requests/pending');
  });

  it('marks only the Pending Requests link as current on /requests/pending', () => {
    renderApp('Manager', '/requests/pending');

    const nav = mainNav();
    expect(
      within(nav).getByRole('link', { name: 'Pending Requests' }).getAttribute('aria-current'),
    ).toBe('page');
    expect(within(nav).getByRole('link', { name: 'Requests' }).hasAttribute('aria-current')).toBe(
      false,
    );
  });

  it.each<Role>(['Employee', 'Manager', 'HR Admin'])(
    'links %s to the attendance page',
    (role) => {
      renderApp(role);

      const link = within(mainNav()).getByRole('link', { name: 'Attendance' });
      expect(link.getAttribute('href')).toBe('/attendance');
    },
  );

  it.each(['/employees', '/employees/new', '/employees/2/edit'])(
    'marks the Employees link as current on %s',
    (path) => {
      renderApp('HR Admin', path);

      const nav = mainNav();
      expect(within(nav).getByRole('link', { name: 'Employees' }).getAttribute('aria-current')).toBe(
        'page',
      );
      expect(
        within(nav).getByRole('link', { name: 'Dashboard' }).hasAttribute('aria-current'),
      ).toBe(false);
    },
  );

  it('marks the link of the open page as current', () => {
    renderApp('HR Admin', '/');

    const nav = mainNav();
    expect(within(nav).getByRole('link', { name: 'Dashboard' }).getAttribute('aria-current')).toBe(
      'page',
    );
    expect(within(nav).getByRole('link', { name: 'Employees' }).hasAttribute('aria-current')).toBe(
      false,
    );
  });

  it('opens and closes the menu for narrow screens', () => {
    renderApp('Employee');
    const menuButton = screen.getByRole('button', { name: 'Open menu' });
    expect(menuButton.getAttribute('aria-expanded')).toBe('false');

    fireEvent.click(menuButton);

    const mobileNav = screen.getByRole('navigation', { name: 'Mobile navigation' });
    expect(linkNames(mobileNav)).toEqual(['Dashboard', 'Attendance', 'Requests']);
    expect(menuButton.getAttribute('aria-expanded')).toBe('true');

    fireEvent.click(within(mobileNav).getByRole('link', { name: 'Dashboard' }));

    expect(screen.queryByRole('navigation', { name: 'Mobile navigation' })).toBeNull();
    screen.getByRole('button', { name: 'Open menu' });
  });
});

describe('User menu', () => {
  it.each<Role>(['Employee', 'Manager', 'HR Admin'])('shows the name and role of %s', (role) => {
    renderApp(role);

    const trigger = screen.getByRole('button', { name: 'User menu' });
    within(trigger).getByText('SA');
    within(trigger).getByText('Sara Ahmad');
    within(trigger).getByText(role);
    expect(trigger.getAttribute('aria-expanded')).toBe('false');

    fireEvent.click(trigger);

    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    const panel = document.getElementById(trigger.getAttribute('aria-controls')!)!;
    within(panel).getByText('Sara Ahmad');
    within(panel).getByText('sara@company.com');
    within(panel).getByText(role);
  });

  it('closes on Escape and returns focus to the button', () => {
    renderApp('Employee');
    const trigger = screen.getByRole('button', { name: 'User menu' });
    fireEvent.click(trigger);
    screen.getByRole('button', { name: 'Logout' });

    fireEvent.keyDown(document, { key: 'Escape' });

    expect(screen.queryByRole('button', { name: 'Logout' })).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it('logs out, clears the session and opens the login page', () => {
    renderApp('HR Admin');

    fireEvent.click(screen.getByRole('button', { name: 'User menu' }));
    fireEvent.click(screen.getByRole('button', { name: 'Logout' }));

    screen.getByRole('heading', { name: 'Welcome back' });
    expect(screen.queryByRole('navigation', { name: 'Main navigation' })).toBeNull();
    expect(localStorage.getItem('token')).toBeNull();
    expect(localStorage.getItem('user')).toBeNull();
  });
});
