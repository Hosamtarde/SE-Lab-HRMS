import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import type {
  AdminDashboard,
  Dashboard,
  EmployeeDashboard,
  ManagerDashboard,
} from '../api/dashboard';
import type { Role } from '../auth/AuthContext';

const EMPLOYEE: EmployeeDashboard = {
  role: 'Employee',
  scope: 'self',
  attendance: {
    status: 'NotCheckedIn',
    checkInTime: null,
    checkOutTime: null,
    workingHours: null,
  },
  requests: { pending: 2, approved: 5, rejected: 1 },
};

const MANAGER: ManagerDashboard = {
  role: 'Manager',
  scope: 'team',
  attendance: { totalEmployees: 6, checkedIn: 3, checkedOut: 1, notCheckedIn: 2 },
  requests: { pending: { total: 4, leave: 2, loan: 1, permission: 1 } },
};

const ADMIN: AdminDashboard = {
  role: 'HR Admin',
  scope: 'company',
  attendance: { totalEmployees: 40, checkedIn: 25, checkedOut: 9, notCheckedIn: 6 },
  requests: { pending: { total: 11, leave: 7, loan: 3, permission: 1 } },
};

type Reply = () => Response | Promise<Response>;

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

// Never answers, so a request stays loading.
const never: Reply = () => new Promise<Response>(() => {});

const fetchMock = vi.fn<typeof fetch>();
// Replies for GET /api/dashboard, one per call; the last one repeats.
let dashboardReplies: Reply[];

function renderPage(role: Role) {
  localStorage.setItem('token', 'abc123');
  localStorage.setItem(
    'user',
    JSON.stringify({
      userId: 12,
      firstName: 'Sara',
      lastName: 'Ahmad',
      email: 'sara@company.com',
      role,
    }),
  );
  render(
    <MemoryRouter initialEntries={['/']}>
      <App />
    </MemoryRouter>,
  );
}

const dashboardCalls = () =>
  fetchMock.mock.calls.filter(([url, init]) => (init?.method ?? 'GET') === 'GET' && url === '/api/dashboard');

const panelOf = (title: string) =>
  screen.getByRole('heading', { level: 2, name: title }).closest('section') as HTMLElement;

// The number shown under a label in a card.
const statOf = (panel: HTMLElement, label: string) =>
  within(panel).getByText(label, { selector: 'dt' }).nextElementSibling?.textContent;

const linkIn = (panel: HTMLElement, name: string) =>
  within(panel).getByRole('link', { name }).getAttribute('href');

function replyWith(dashboard: Dashboard) {
  dashboardReplies = [() => json(dashboard)];
}

describe('HomePage (dashboard)', () => {
  beforeEach(() => {
    dashboardReplies = [() => json(EMPLOYEE)];
    fetchMock.mockReset();
    fetchMock.mockImplementation(async (url) => {
      if (url === '/api/dashboard') {
        return (dashboardReplies.length > 1 ? dashboardReplies.shift()! : dashboardReplies[0])();
      }
      if (url === '/api/notifications/unread-count') {
        return json({ count: 0 });
      }
      throw new Error(`Unexpected request ${String(url)}`);
    });
    vi.stubGlobal('fetch', fetchMock);
  });

  it('shows the title and the loading state while the dashboard loads', () => {
    dashboardReplies = [never];
    renderPage('Employee');

    screen.getByRole('heading', { level: 1, name: 'Dashboard' });
    screen.getByText('Loading...');
    expect(screen.queryByRole('heading', { level: 2 })).toBeNull();
  });

  it('calls GET /api/dashboard with the token', async () => {
    renderPage('Employee');

    await screen.findByRole('heading', { name: "Today's attendance" });
    expect(dashboardCalls()).toHaveLength(1);
    expect(dashboardCalls()[0][1]?.headers).toMatchObject({ Authorization: 'Bearer abc123' });
  });

  it('shows the error with a retry button that loads the dashboard again', async () => {
    dashboardReplies = [
      () => json({ message: 'Database unavailable' }, 500),
      () => json(MANAGER),
    ];
    renderPage('Manager');

    const alert = await screen.findByRole('alert');
    within(alert).getByText('Could not load the dashboard');
    within(alert).getByText('Database unavailable');

    fireEvent.click(within(alert).getByRole('button', { name: 'Try again' }));

    await screen.findByRole('heading', { name: 'Team attendance today' });
    expect(screen.queryByRole('alert')).toBeNull();
    expect(dashboardCalls()).toHaveLength(2);
  });

  it('shows the error state for an answer it does not know, and keeps the navigation', async () => {
    dashboardReplies = [() => json({ count: 3 })];
    renderPage('Employee');

    const alert = await screen.findByRole('alert');
    within(alert).getByText('Could not load the dashboard');
    within(alert).getByText('The server sent an unexpected answer');
    screen.getByRole('navigation', { name: 'Main navigation' });
  });

  describe('Employee', () => {
    it('shows the own requests per status with a link to the requests page', async () => {
      renderPage('Employee');

      await screen.findByRole('heading', { name: 'My requests' });
      const requests = panelOf('My requests');
      expect(statOf(requests, 'Pending')).toBe('2');
      expect(statOf(requests, 'Approved')).toBe('5');
      expect(statOf(requests, 'Rejected')).toBe('1');
      expect(linkIn(requests, 'View my requests')).toBe('/requests');
      expect(screen.queryByRole('heading', { name: 'Pending requests' })).toBeNull();
    });

    it('shows "Not checked in" with a link to the attendance page', async () => {
      renderPage('Employee');

      await screen.findByRole('heading', { name: "Today's attendance" });
      const attendance = panelOf("Today's attendance");
      within(attendance).getByText('Not checked in');
      within(attendance).getByText('No check-in recorded today.');
      expect(within(attendance).queryByText(/Hours worked today/)).toBeNull();
      expect(linkIn(attendance, 'Go to attendance')).toBe('/attendance');
    });

    it('shows the check-in time while checked in', async () => {
      replyWith({
        ...EMPLOYEE,
        attendance: {
          status: 'CheckedIn',
          checkInTime: '08:30:15',
          checkOutTime: null,
          workingHours: null,
        },
      });
      renderPage('Employee');

      await screen.findByRole('heading', { name: "Today's attendance" });
      const attendance = panelOf("Today's attendance");
      within(attendance).getByText('Checked in at 08:30');
      expect(within(attendance).queryByText('Not checked in')).toBeNull();
      expect(within(attendance).queryByText(/Hours worked today/)).toBeNull();
    });

    it('shows the check-out time and the working hours after the check-out', async () => {
      replyWith({
        ...EMPLOYEE,
        attendance: {
          status: 'CheckedOut',
          checkInTime: '08:00:00',
          checkOutTime: '15:32:00',
          workingHours: 7.53,
        },
      });
      renderPage('Employee');

      await screen.findByRole('heading', { name: "Today's attendance" });
      const attendance = panelOf("Today's attendance");
      within(attendance).getByText('Checked out at 15:32');
      within(attendance).getByText('Checked in at 08:00');
      expect(within(attendance).getByText(/Hours worked today/).textContent).toBe(
        'Hours worked today: 7 h 32 min',
      );
    });
  });

  describe.each([
    ['Manager', MANAGER, 'Team attendance today'],
    ['HR Admin', ADMIN, 'Company attendance today'],
  ] as const)('%s', (role, dashboard, attendanceTitle) => {
    beforeEach(() => replyWith(dashboard));

    it(`shows "${attendanceTitle}" with the four numbers`, async () => {
      renderPage(role);

      await screen.findByRole('heading', { name: attendanceTitle });
      const attendance = panelOf(attendanceTitle);
      expect(statOf(attendance, 'Total')).toBe(String(dashboard.attendance.totalEmployees));
      expect(statOf(attendance, 'Checked in')).toBe(String(dashboard.attendance.checkedIn));
      expect(statOf(attendance, 'Checked out')).toBe(String(dashboard.attendance.checkedOut));
      expect(statOf(attendance, 'Not checked in')).toBe(
        String(dashboard.attendance.notCheckedIn),
      );
      expect(screen.queryByRole('heading', { name: "Today's attendance" })).toBeNull();
      expect(screen.queryByRole('heading', { name: 'My requests' })).toBeNull();
    });

    it('shows the pending requests per type with a link to the pending requests page', async () => {
      renderPage(role);

      await screen.findByRole('heading', { name: 'Pending requests' });
      const pending = panelOf('Pending requests');
      const { total, leave, loan, permission } = dashboard.requests.pending;
      expect(statOf(pending, 'Total')).toBe(String(total));
      expect(statOf(pending, 'Leave')).toBe(String(leave));
      expect(statOf(pending, 'Loan')).toBe(String(loan));
      expect(statOf(pending, 'Permission')).toBe(String(permission));
      expect(linkIn(pending, 'Review pending requests')).toBe('/requests/pending');
    });
  });

  it('tells the Manager and the HR Admin the scope in the title', async () => {
    replyWith(MANAGER);
    renderPage('Manager');
    await screen.findByRole('heading', { name: 'Team attendance today' });
    screen.getByText('Active employees you manage');
    expect(screen.queryByRole('heading', { name: 'Company attendance today' })).toBeNull();
  });
});
