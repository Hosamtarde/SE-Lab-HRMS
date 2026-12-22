import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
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
  it('shows the HR Admin the Dashboard, Attendance, Requests, Pending Requests, Employees and Notifications links', () => {
    renderApp('HR Admin');

    expect(linkNames(mainNav())).toEqual([
      'Dashboard',
      'Attendance',
      'Requests',
      'Pending Requests',
      'Employees',
      'Notifications',
    ]);
  });

  it('shows the Manager the Dashboard, Attendance, Requests, Pending Requests and Notifications links', () => {
    renderApp('Manager');

    expect(linkNames(mainNav())).toEqual([
      'Dashboard',
      'Attendance',
      'Requests',
      'Pending Requests',
      'Notifications',
    ]);
  });

  it('shows the Employee the Dashboard, Attendance, Requests and Notifications links', () => {
    renderApp('Employee');

    expect(linkNames(mainNav())).toEqual(['Dashboard', 'Attendance', 'Requests', 'Notifications']);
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
    expect(linkNames(mobileNav)).toEqual(['Dashboard', 'Attendance', 'Requests', 'Notifications']);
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

describe('Notifications link', () => {
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

  function stubUnreadCount(count: number) {
    const fetchMock = vi.fn<typeof fetch>(async () => json({ count }));
    vi.stubGlobal('fetch', fetchMock);
    return fetchMock;
  }

  it.each<Role>(['Employee', 'Manager', 'HR Admin'])(
    'links %s to the notifications page with the unread count',
    async (role) => {
      const fetchMock = stubUnreadCount(3);
      renderApp(role);

      const link = await within(mainNav()).findByRole('link', { name: 'Notifications 3 unread' });
      expect(link.getAttribute('href')).toBe('/notifications');
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/notifications/unread-count',
        expect.objectContaining({
          method: 'GET',
          headers: expect.objectContaining({ Authorization: 'Bearer abc123' }),
        }),
      );
    },
  );

  it('shows no count when nothing is unread', async () => {
    const fetchMock = stubUnreadCount(0);
    renderApp('Employee');

    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    within(mainNav()).getByRole('link', { name: 'Notifications' });
  });

  it('shows 99+ for a large count', async () => {
    stubUnreadCount(150);
    renderApp('Manager');

    await within(mainNav()).findByRole('link', { name: 'Notifications 99+ unread' });
  });

  it('shows the count in the menu for narrow screens too', async () => {
    stubUnreadCount(2);
    renderApp('Employee');
    await within(mainNav()).findByRole('link', { name: 'Notifications 2 unread' });

    fireEvent.click(screen.getByRole('button', { name: 'Open menu' }));

    const mobileNav = screen.getByRole('navigation', { name: 'Mobile navigation' });
    within(mobileNav).getByRole('link', { name: 'Notifications 2 unread' });
  });

  it('shows the link without a count when the count cannot be read', async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => json({ message: 'Server down' }, 500));
    vi.stubGlobal('fetch', fetchMock);
    renderApp('HR Admin');

    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    within(mainNav()).getByRole('link', { name: 'Notifications' });
  });
});
