import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { App } from '../App';

function renderAt(path = '/') {
  render(
    <MemoryRouter initialEntries={[path]}>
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
  it('shows only the logo, no account menu, bell or links when logged out', () => {
    renderAt('/unknown');

    screen.getByRole('img', { name: 'BestHR' });
    expect(screen.queryByRole('button', { name: 'Account menu' })).toBeNull();
    expect(screen.queryByRole('button', { name: /Notifications/ })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Open menu' })).toBeNull();
    expect(within(screen.getByRole('navigation', { name: 'Main navigation' })).queryAllByRole('link')).toHaveLength(0);
  });

  it('links the BestHR logo to the dashboard and offers a skip link', () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{"count":0}')));
    storeUser('Employee');
    renderAt('/attendance');

    const logo = screen.getByRole('img', { name: 'BestHR' }).closest('a')!;
    expect(logo.getAttribute('href')).toBe('/');
    expect(screen.getByRole('link', { name: 'Skip to content' }).getAttribute('href')).toBe('#main');
    expect(screen.getByRole('main').id).toBe('main');
  });

  it('signs out from the account menu and opens the login page', () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{"count":0}')));
    storeUser('Manager');
    renderAt();
    const accountMenu = screen.getByRole('button', { name: 'Account menu' });
    within(accountMenu).getByText('Sara Ahmad');
    within(accountMenu).getByText('Manager');

    fireEvent.click(accountMenu);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Sign out' }));

    screen.getByRole('heading', { name: 'Welcome back' });
    expect(screen.queryByRole('button', { name: 'Account menu' })).toBeNull();
    expect(localStorage.getItem('token')).toBeNull();
    expect(localStorage.getItem('user')).toBeNull();
  });

  it('adds a shadow to the top bar once the page is scrolled', () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{"count":0}')));
    storeUser('Employee');
    renderAt('/attendance');
    const header = screen.getByRole('banner');
    expect(header.className).toContain('border-ink-200/60');

    Object.defineProperty(window, 'scrollY', { value: 120, configurable: true });
    fireEvent.scroll(window);

    expect(header.className).toContain('shadow-');
    Object.defineProperty(window, 'scrollY', { value: 0, configurable: true });
  });
});

describe('Layout navigation', () => {
  it('shows the Employees link to the HR Admin', () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{"count":0}')));
    storeUser('HR Admin');
    renderAt();

    const link = screen.getByRole('link', { name: 'Employees' });
    expect(link.getAttribute('href')).toBe('/employees');
  });

  it.each(['Manager', 'Employee'])('hides the Employees link from %s', (role) => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{"count":0}')));
    storeUser(role);
    renderAt();

    screen.getByRole('link', { name: 'Dashboard' });
    expect(screen.queryByRole('link', { name: 'Employees' })).toBeNull();
  });
});
