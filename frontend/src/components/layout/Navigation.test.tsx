import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';
import type { NotificationItem } from '../../api/notifications';
import type { Role } from '../../auth/AuthContext';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const never = () => new Promise<Response>(() => {});

const UNREAD: NotificationItem = {
  notificationId: 7,
  title: 'Loan request approved',
  message: 'Your loan request was approved.',
  notificationType: 'request',
  isRead: false,
  createdAt: '2026-03-10T08:00:00.000Z',
};
const READ: NotificationItem = {
  notificationId: 6,
  title: 'Leave request rejected',
  message: 'Your leave request was rejected.',
  notificationType: 'request',
  isRead: true,
  createdAt: '2026-03-09T08:00:00.000Z',
};

type Reply = () => Response | Promise<Response>;
let replies: Record<string, Reply>;
let unread: number;
const fetchMock = vi.fn<typeof fetch>();

function renderApp(role: Role, path = '/attendance') {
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

const callsTo = (method: string, url: string) =>
  fetchMock.mock.calls.filter(
    ([callUrl, init]) => (init?.method ?? 'GET') === method && callUrl === url,
  );

const mainNav = () => screen.getByRole('navigation', { name: 'Main navigation' });
const linkNames = (nav: HTMLElement) =>
  within(nav)
    .getAllByRole('link')
    .map((link) => link.textContent);
const bell = () => screen.getByRole('button', { name: /^Notifications/ });

beforeEach(() => {
  unread = 0;
  replies = {
    'GET /api/notifications/unread-count': () => json({ count: unread }),
    'GET /api/notifications': () => json([UNREAD, READ]),
    'GET /api/attendance/today': never,
    'GET /api/dashboard': never,
    'PATCH /api/notifications/7/read': () => {
      unread = 0;
      return json({ ...UNREAD, isRead: true });
    },
  };
  fetchMock.mockReset();
  fetchMock.mockImplementation(async (url, init) => replies[`${init?.method ?? 'GET'} ${url}`]());
  vi.stubGlobal('fetch', fetchMock);
});

describe('Top navigation', () => {
  it('shows the HR Admin the Dashboard, Attendance, Requests, Pending Requests, Employees and Payroll links', () => {
    renderApp('HR Admin');

    expect(linkNames(mainNav())).toEqual([
      'Dashboard',
      'Attendance',
      'Requests',
      'Pending Requests',
      'Employees',
      'Payroll',
    ]);
    expect(within(mainNav()).getByRole('link', { name: 'Payroll' }).getAttribute('href')).toBe(
      '/payroll',
    );
  });

  it('shows the Manager the Dashboard, Attendance, Requests, Pending Requests and My payslips links', () => {
    renderApp('Manager');

    expect(linkNames(mainNav())).toEqual([
      'Dashboard',
      'Attendance',
      'Requests',
      'Pending Requests',
      'My payslips',
    ]);
  });

  it('shows the Employee the Dashboard, Attendance, Requests and My payslips links', () => {
    renderApp('Employee');

    expect(linkNames(mainNav())).toEqual(['Dashboard', 'Attendance', 'Requests', 'My payslips']);
    expect(within(mainNav()).getByRole('link', { name: 'My payslips' }).getAttribute('href')).toBe(
      '/payroll/me',
    );
    expect(within(mainNav()).queryByRole('link', { name: 'Pending Requests' })).toBeNull();
    expect(within(mainNav()).queryByRole('link', { name: 'Payroll' })).toBeNull();
  });

  it.each([
    '/payroll',
    '/payroll/run',
    '/payroll/runs/2026-11',
    '/payroll/payslips',
    '/payroll/payslips/4',
    '/payroll/me',
  ])('marks the Payroll link of the HR Admin as current on %s', (path) => {
    replies['GET /api/payroll/runs'] = never;
    replies['GET /api/payroll'] = never;
    replies['GET /api/payroll?month=2026-11'] = never;
    replies['GET /api/payroll/4'] = never;
    replies['GET /api/payroll/me'] = never;
    replies['GET /api/employees'] = never;
    replies['GET /api/departments'] = never;
    renderApp('HR Admin', path);

    expect(
      within(mainNav()).getByRole('link', { name: 'Payroll' }).getAttribute('aria-current'),
    ).toBe('page');
    expect(
      within(mainNav()).getByRole('link', { name: 'Employees' }).hasAttribute('aria-current'),
    ).toBe(false);
  });

  it.each(['/payroll/me', '/payroll/payslips/4'])(
    'marks the My payslips link of an Employee as current on %s',
    (path) => {
      replies['GET /api/payroll/me'] = never;
      replies['GET /api/payroll/4'] = never;
      renderApp('Employee', path);

      expect(
        within(mainNav()).getByRole('link', { name: 'My payslips' }).getAttribute('aria-current'),
      ).toBe('page');
    },
  );

  it.each<Role>(['Employee', 'Manager', 'HR Admin'])('shows %s no Notifications link', (role) => {
    renderApp(role);

    expect(within(mainNav()).queryByRole('link', { name: /Notifications/ })).toBeNull();
  });

  it('marks only the Pending Requests link as current on /requests/pending', () => {
    replies['GET /api/requests/pending'] = never;
    renderApp('Manager', '/requests/pending');

    const nav = mainNav();
    expect(
      within(nav).getByRole('link', { name: 'Pending Requests' }).getAttribute('aria-current'),
    ).toBe('page');
    expect(within(nav).getByRole('link', { name: 'Requests' }).hasAttribute('aria-current')).toBe(
      false,
    );
  });

  it.each(['/employees', '/employees/new', '/employees/2/edit'])(
    'marks the Employees link as current on %s',
    (path) => {
      replies['GET /api/employees'] = never;
      replies['GET /api/employees/2'] = never;
      replies['GET /api/departments'] = never;
      replies['GET /api/employees/managers'] = never;
      renderApp('HR Admin', path);

      const nav = mainNav();
      expect(
        within(nav).getByRole('link', { name: 'Employees' }).getAttribute('aria-current'),
      ).toBe('page');
      expect(
        within(nav).getByRole('link', { name: 'Dashboard' }).hasAttribute('aria-current'),
      ).toBe(false);
    },
  );

  it('marks the Dashboard link as current on the dashboard', () => {
    renderApp('HR Admin', '/');

    const nav = mainNav();
    expect(within(nav).getByRole('link', { name: 'Dashboard' }).getAttribute('aria-current')).toBe(
      'page',
    );
    expect(within(nav).getByRole('link', { name: 'Employees' }).hasAttribute('aria-current')).toBe(
      false,
    );
  });

  it('opens the menu for narrow screens and closes it after a link is chosen', () => {
    renderApp('Employee');
    const menuButton = screen.getByRole('button', { name: 'Open menu' });
    expect(menuButton.getAttribute('aria-expanded')).toBe('false');

    fireEvent.click(menuButton);

    const mobileNav = screen.getByRole('navigation', { name: 'Mobile navigation' });
    expect(menuButton.getAttribute('aria-controls')).toBe(mobileNav.id);
    expect(linkNames(mobileNav)).toEqual(['Dashboard', 'Attendance', 'Requests', 'My payslips']);
    expect(menuButton.getAttribute('aria-expanded')).toBe('true');
    expect(menuButton.getAttribute('aria-label')).toBe('Close menu');

    fireEvent.click(within(mobileNav).getByRole('link', { name: 'Dashboard' }));

    expect(screen.queryByRole('navigation', { name: 'Mobile navigation' })).toBeNull();
    screen.getByRole('button', { name: 'Open menu' });
  });

  it('closes the menu for narrow screens with Escape and gives the focus back', () => {
    renderApp('HR Admin');
    const menuButton = screen.getByRole('button', { name: 'Open menu' });
    fireEvent.click(menuButton);
    expect(linkNames(screen.getByRole('navigation', { name: 'Mobile navigation' }))).toContain(
      'Payroll',
    );

    fireEvent.keyDown(document, { key: 'Tab' });
    screen.getByRole('navigation', { name: 'Mobile navigation' });

    fireEvent.keyDown(document, { key: 'Escape' });

    expect(screen.queryByRole('navigation', { name: 'Mobile navigation' })).toBeNull();
    expect(document.activeElement).toBe(menuButton);
  });

  it('closes the menu for narrow screens with its own button', () => {
    renderApp('Manager');
    fireEvent.click(screen.getByRole('button', { name: 'Open menu' }));

    fireEvent.click(screen.getByRole('button', { name: 'Close menu' }));

    expect(screen.queryByRole('navigation', { name: 'Mobile navigation' })).toBeNull();
  });
});

describe('Account menu', () => {
  it.each<Role>(['Employee', 'Manager', 'HR Admin'])(
    'shows the initials, name, email and role of %s',
    (role) => {
      renderApp(role);

      const trigger = screen.getByRole('button', { name: 'Account menu' });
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
      expect(document.activeElement).toBe(
        within(panel).getByRole('menuitem', { name: 'My payslips' }),
      );
      within(panel).getByRole('menuitem', { name: 'Sign out' });
    },
  );

  it.each<Role>(['Employee', 'Manager', 'HR Admin'])(
    'opens My payslips from the account menu of %s',
    async (role) => {
      replies['GET /api/payroll/me'] = () => json([]);
      renderApp(role);

      fireEvent.click(screen.getByRole('button', { name: 'Account menu' }));
      fireEvent.click(screen.getByRole('menuitem', { name: 'My payslips' }));

      await screen.findByRole('heading', { name: 'No payslips yet' });
      expect(screen.queryByRole('menuitem', { name: 'Sign out' })).toBeNull();
    },
  );

  it('closes on Escape and returns the focus to the button', () => {
    renderApp('Employee');
    const trigger = screen.getByRole('button', { name: 'Account menu' });
    fireEvent.click(trigger);
    screen.getByRole('menuitem', { name: 'Sign out' });

    fireEvent.keyDown(document, { key: 'Escape' });

    expect(screen.queryByRole('menuitem', { name: 'Sign out' })).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it('signs out, clears the session and opens the login page', () => {
    renderApp('HR Admin');

    fireEvent.click(screen.getByRole('button', { name: 'Account menu' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Sign out' }));

    screen.getByRole('heading', { name: 'Welcome back' });
    expect(screen.queryByRole('navigation', { name: 'Main navigation' })).toBeNull();
    expect(localStorage.getItem('token')).toBeNull();
    expect(localStorage.getItem('user')).toBeNull();
  });
});

describe('Notification bell', () => {
  it.each<Role>(['Employee', 'Manager', 'HR Admin'])(
    'shows %s the unread count on the bell',
    async (role) => {
      unread = 3;
      renderApp(role);

      const button = await screen.findByRole('button', { name: 'Notifications, 3 unread' });
      within(button).getByText('3');
      expect(callsTo('GET', '/api/notifications/unread-count')).toHaveLength(1);
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/notifications/unread-count',
        expect.objectContaining({
          headers: expect.objectContaining({ Authorization: 'Bearer abc123' }),
        }),
      );
    },
  );

  it('shows no count when nothing is unread', async () => {
    renderApp('Employee');

    await waitFor(() => expect(callsTo('GET', '/api/notifications/unread-count')).toHaveLength(1));
    expect(bell().getAttribute('aria-label')).toBe('Notifications');
    expect(bell().textContent).toBe('');
  });

  it('shows 99+ for a large count', async () => {
    unread = 150;
    renderApp('Manager');

    const button = await screen.findByRole('button', { name: 'Notifications, 99+ unread' });
    within(button).getByText('99+');
  });

  it('shows the bell without a count when the count cannot be read', async () => {
    replies['GET /api/notifications/unread-count'] = () => json({ message: 'Server down' }, 500);
    renderApp('HR Admin');

    await waitFor(() => expect(callsTo('GET', '/api/notifications/unread-count')).toHaveLength(1));
    expect(bell().getAttribute('aria-label')).toBe('Notifications');
  });

  it('opens the latest notifications with the unread one highlighted', async () => {
    unread = 1;
    renderApp('Employee');
    await screen.findByRole('button', { name: 'Notifications, 1 unread' });

    fireEvent.click(bell());

    expect(bell().getAttribute('aria-expanded')).toBe('true');
    const panel = screen.getByRole('dialog', { name: 'Latest notifications' });
    within(panel).getByText('Loading...');
    await within(panel).findByText('Loan request approved');
    within(panel).getByText('1 unread');
    within(panel).getByText('(unread)');
    within(panel).getByText('Leave request rejected');
    within(panel).getByText('Your leave request was rejected.');
    expect(within(panel).getAllByRole('button', { name: /as read/ })).toHaveLength(1);
    expect(callsTo('GET', '/api/notifications')).toHaveLength(1);
  });

  it('shows only the eight newest notifications', async () => {
    replies['GET /api/notifications'] = () =>
      json(
        Array.from({ length: 10 }, (_, index) => ({
          ...READ,
          notificationId: index + 1,
          title: `Notice ${index + 1}`,
        })),
      );
    renderApp('Employee');

    fireEvent.click(bell());

    const panel = screen.getByRole('dialog', { name: 'Latest notifications' });
    await within(panel).findByText('Notice 8');
    expect(within(panel).queryByText('Notice 9')).toBeNull();
    expect(within(panel).getAllByRole('listitem')).toHaveLength(8);
  });

  it('marks one notification as read and reads the count again', async () => {
    unread = 1;
    renderApp('Employee');
    await screen.findByRole('button', { name: 'Notifications, 1 unread' });
    fireEvent.click(bell());
    const panel = screen.getByRole('dialog', { name: 'Latest notifications' });

    fireEvent.click(
      await within(panel).findByRole('button', { name: 'Mark "Loan request approved" as read' }),
    );

    await screen.findByRole('button', { name: 'Notifications' });
    expect(callsTo('PATCH', '/api/notifications/7/read')).toHaveLength(1);
    expect(within(panel).queryByRole('button', { name: /as read/ })).toBeNull();
    expect(within(panel).queryByText('(unread)')).toBeNull();
    expect(callsTo('GET', '/api/notifications/unread-count')).toHaveLength(2);
  });

  it('shows the error when marking as read fails and loads again on retry', async () => {
    replies['PATCH /api/notifications/7/read'] = () =>
      json({ message: 'Notification not found' }, 404);
    renderApp('Employee');
    fireEvent.click(bell());
    const panel = screen.getByRole('dialog', { name: 'Latest notifications' });

    fireEvent.click(await within(panel).findByRole('button', { name: /as read/ }));

    within(await within(panel).findByRole('alert')).getByText('Notification not found');
    fireEvent.click(within(panel).getByRole('button', { name: 'Try again' }));
    await within(panel).findByText('Loan request approved');
    expect(callsTo('GET', '/api/notifications')).toHaveLength(2);
  });

  it('shows an empty message when there are no notifications', async () => {
    replies['GET /api/notifications'] = () => json([]);
    renderApp('Manager');

    fireEvent.click(bell());

    await screen.findByText('No notifications yet.');
  });

  it('shows an error with a retry when the list cannot be loaded', async () => {
    replies['GET /api/notifications'] = () => json({ message: 'Server down' }, 500);
    renderApp('HR Admin');

    fireEvent.click(bell());

    const alert = await screen.findByRole('alert');
    within(alert).getByText('Could not load notifications');
    within(alert).getByText('Server down');
  });

  it('links to all notifications and closes the panel', async () => {
    replies['GET /api/notifications'] = never;
    renderApp('Employee');
    fireEvent.click(bell());

    const viewAll = screen.getByRole('link', { name: 'View all notifications' });
    expect(viewAll.getAttribute('href')).toBe('/notifications');
    fireEvent.click(viewAll);

    await screen.findByRole('heading', { level: 1, name: 'Notifications' });
    expect(screen.queryByRole('dialog', { name: 'Latest notifications' })).toBeNull();
  });

  it('closes on Escape and on a second click, reloading the list on each open', async () => {
    renderApp('Employee');
    fireEvent.click(bell());
    await screen.findByText('Loan request approved');

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Latest notifications' })).toBeNull();
    expect(document.activeElement).toBe(bell());

    fireEvent.click(bell());
    await screen.findByText('Loan request approved');
    fireEvent.click(bell());
    expect(screen.queryByRole('dialog', { name: 'Latest notifications' })).toBeNull();
    expect(callsTo('GET', '/api/notifications')).toHaveLength(2);
  });
});
