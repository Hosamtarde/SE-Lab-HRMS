import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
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

const CHECKED_IN: EmployeeDashboard['attendance'] = {
  status: 'CheckedIn',
  checkInTime: '08:05:12',
  checkOutTime: null,
  workingHours: null,
};

const CHECKED_OUT: EmployeeDashboard['attendance'] = {
  status: 'CheckedOut',
  checkInTime: '08:05:12',
  checkOutTime: '16:20:40',
  workingHours: 8.25,
};

const MANAGER: ManagerDashboard = {
  role: 'Manager',
  scope: 'team',
  attendance: {
    totalEmployees: 6,
    checkedIn: 3,
    checkedOut: 1,
    notCheckedIn: 2,
  },
  requests: { pending: { total: 4, leave: 2, loan: 1, permission: 1 } },
};

const ADMIN: AdminDashboard = {
  role: 'HR Admin',
  scope: 'company',
  attendance: {
    totalEmployees: 40,
    checkedIn: 25,
    checkedOut: 9,
    notCheckedIn: 6,
  },
  requests: { pending: { total: 1, leave: 1, loan: 0, permission: 0 } },
};

type Reply = () => Response | Promise<Response>;

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const never: Reply = () => new Promise<Response>(() => {});

const fetchMock = vi.fn<typeof fetch>();
let dashboardReplies: Reply[];
let payslipReply: Reply;

const PAYSLIP = {
  payrollId: 41,
  userId: 12,
  employeeName: 'Sara Ahmad',
  position: 'Developer',
  departmentId: 2,
  departmentName: 'Information Technology',
  salaryMonth: '2026-11',
  basicSalary: 4000,
  bonuses: 250,
  deductions: 75.5,
  netSalary: 4174.5,
  paymentStatus: 'Paid',
  paidAt: '2026-11-28T09:00:00.000Z',
  generatedAt: '2026-11-27T09:00:00.000Z',
};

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
  fetchMock.mock.calls.filter(
    ([url, init]) => (init?.method ?? 'GET') === 'GET' && url === '/api/dashboard',
  );

const panelOf = (title: string) =>
  screen.getByRole('heading', { level: 2, name: title }).closest('section') as HTMLElement;

const hero = () => screen.getByRole('heading', { level: 1 }).closest('section') as HTMLElement;

const card = (label: string) =>
  screen.getByText(label, { selector: 'span.font-medium' }).parentElement as HTMLElement;

const hrefOf = (element: HTMLElement) => element.getAttribute('href');

function replyWith(dashboard: Dashboard) {
  dashboardReplies = [() => json(dashboard)];
}

describe('HomePage (dashboard)', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 23, 9, 30));
    dashboardReplies = [() => json(EMPLOYEE)];
    payslipReply = () => json([PAYSLIP]);
    fetchMock.mockReset();
    fetchMock.mockImplementation(async (url) => {
      if (url === '/api/dashboard') {
        return (dashboardReplies.length > 1 ? dashboardReplies.shift()! : dashboardReplies[0])();
      }
      if (url === '/api/notifications/unread-count') {
        return json({ count: 0 });
      }
      if (url === '/api/payroll/me') {
        return payslipReply();
      }
      if (url === '/api/attendance/today') {
        return json({
          attendanceDate: '2026-12-23',
          checkInTime: null,
          checkOutTime: null,
          workingHours: null,
        });
      }
      if (String(url).startsWith('/api/attendance?')) {
        return json([]);
      }
      return never();
    });
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('greets the user with the date and shows the loading state', () => {
    dashboardReplies = [never];
    renderPage('Employee');

    screen.getByRole('heading', { level: 1, name: 'Good morning, Sara' });
    within(hero()).getByText(/^Wednesday,? 23 December 2026$/);
    screen.getByRole('status');
    screen.getByText('Loading...');
    expect(screen.queryByRole('heading', { level: 2 })).toBeNull();
  });

  it.each([
    [14, 'Good afternoon, Sara'],
    [19, 'Good evening, Sara'],
  ])('greets at %s:00 with "%s"', async (hour, greeting) => {
    vi.setSystemTime(new Date(2026, 11, 23, hour));
    renderPage('Employee');

    await screen.findByRole('heading', { level: 1, name: greeting });
  });

  it('calls GET /api/dashboard with the token', async () => {
    renderPage('Employee');

    await screen.findByRole('heading', { name: "Today's attendance" });
    expect(dashboardCalls()).toHaveLength(1);
    expect(dashboardCalls()[0][1]?.headers).toMatchObject({
      Authorization: 'Bearer abc123',
    });
  });

  it('shows the error with a retry button that loads the dashboard again', async () => {
    dashboardReplies = [() => json({ message: 'Database unavailable' }, 500), () => json(EMPLOYEE)];
    renderPage('Employee');

    const alert = await screen.findByRole('alert');
    within(alert).getByText('Could not load the dashboard');
    within(alert).getByText('Database unavailable');
    within(hero()).getByText("Today's summary is not available right now.");

    fireEvent.click(within(alert).getByRole('button', { name: 'Try again' }));

    await screen.findByRole('heading', { name: "Today's attendance" });
    expect(dashboardCalls()).toHaveLength(2);
  });

  it('shows the error state for an answer it does not know, and keeps the navigation', async () => {
    dashboardReplies = [() => json({ scope: 'other' })];
    renderPage('Manager');

    const alert = await screen.findByRole('alert');
    within(alert).getByText('The server sent an unexpected answer');
    screen.getByRole('navigation', { name: 'Main navigation' });
    within(hero()).getByRole('link', { name: 'Review requests' });
  });

  describe('Employee', () => {
    it('shows the own requests as cards that open the requests page', async () => {
      renderPage('Employee');

      await screen.findByRole('heading', { name: 'My requests' });
      const expected = [
        ['Pending', '2'],
        ['Approved', '5'],
        ['Rejected', '1'],
      ];
      for (const [label, value] of expected) {
        const link = card(label);
        expect(link.tagName).toBe('A');
        expect(hrefOf(link)).toBe('/requests');
        within(link).getByText(value, { selector: '.sr-only' });
      }
      screen.getByRole('img', {
        name: 'My requests by status: Pending 2, Approved 5, Rejected 1',
      });
      expect(
        hrefOf(
          within(panelOf('My requests')).getByRole('link', {
            name: 'View all',
          }),
        ),
      ).toBe('/requests');
    });

    it('shows the latest net pay as a card that opens that payslip', async () => {
      renderPage('Employee');

      const link = (await screen.findByText('Latest net pay', { selector: 'span.font-medium' }))
        .parentElement as HTMLElement;
      expect(hrefOf(link)).toBe('/payroll/payslips/41');
      within(link).getByText('4175', { selector: '.sr-only' });
      within(link).getByText('November 2026');
    });

    it.each<[Reply, string]>([
      [() => json([]), 'No payslips yet'],
      [
        () => json({ statusCode: 500, message: 'Internal server error' }, 500),
        'Not available right now',
      ],
    ])('links the latest net pay card to My payslips without a payslip', async (reply, hint) => {
      payslipReply = reply;
      renderPage('Employee');

      const link = (await screen.findByText(hint)).closest('a') as HTMLElement;
      expect(hrefOf(link)).toBe('/payroll/me');
      within(link).getByText('Latest net pay');
    });

    it('offers Check in and New request in the banner before the check-in', async () => {
      renderPage('Employee');

      await within(hero()).findByText('You have not checked in yet today.');
      expect(hrefOf(within(hero()).getByRole('link', { name: 'Check in' }))).toBe('/attendance');
      expect(hrefOf(within(hero()).getByRole('link', { name: 'New request' }))).toBe('/requests');
      const today = panelOf("Today's attendance");
      within(today).getByText('No check-in recorded today.');
      expect(hrefOf(within(today).getByRole('link', { name: 'Check in' }))).toBe('/attendance');
      expect(hrefOf(within(today).getByRole('link', { name: 'Open attendance' }))).toBe(
        '/attendance',
      );
    });

    it('offers Check out and shows the workday while checked in', async () => {
      replyWith({ ...EMPLOYEE, attendance: CHECKED_IN });
      renderPage('Employee');

      await within(hero()).findByText(
        'You checked in at 08:05. Remember to check out at the end of your day.',
      );
      expect(hrefOf(within(hero()).getByRole('link', { name: 'Check out' }))).toBe('/attendance');
      const today = panelOf("Today's attendance");
      within(today).getByRole('img', { name: 'Working since 08:05' });
      within(today).getByText('Checked in at 08:05.');
    });

    it('shows the check-out time and the working hours after the check-out', async () => {
      replyWith({ ...EMPLOYEE, attendance: CHECKED_OUT });
      renderPage('Employee');

      await within(hero()).findByText('You checked out at 16:20 after 8 h 15 min of work today.');
      expect(within(hero()).queryByRole('link', { name: /Check (in|out)/ })).toBeNull();
      const today = panelOf("Today's attendance");
      within(today).getByRole('img', { name: 'Worked from 08:05 to 16:20' });
      within(today).getByText(/Checked in at 08:05, checked out at 16:20\./);
      expect(within(today).getByText('8 h 15 min').tagName).toBe('STRONG');
    });

    it('leaves out the working hours when the server has none yet', async () => {
      replyWith({
        ...EMPLOYEE,
        attendance: { ...CHECKED_OUT, workingHours: null },
      });
      renderPage('Employee');

      await within(hero()).findByText('You checked out at 16:20.');
      expect(within(panelOf("Today's attendance")).queryByText(/Hours worked/)).toBeNull();
    });

    it('invites a first request when there are none', async () => {
      replyWith({
        ...EMPLOYEE,
        requests: { pending: 0, approved: 0, rejected: 0 },
      });
      renderPage('Employee');

      const panel = await screen.findByRole('heading', {
        name: 'No requests yet',
      });
      const myRequests = panel.closest('section') as HTMLElement;
      expect(hrefOf(within(myRequests).getByRole('link', { name: 'New request' }))).toBe(
        '/requests',
      );
      expect(screen.queryByRole('img', { name: /My requests by status/ })).toBeNull();
    });

    it('opens the attendance page from the Check in quick action', async () => {
      renderPage('Employee');

      fireEvent.click(await within(hero()).findByRole('link', { name: 'Check in' }));

      await screen.findByRole('heading', { level: 1, name: 'Attendance' });
    });

    it('opens the requests page from a request card', async () => {
      renderPage('Employee');
      await screen.findByRole('heading', { name: 'My requests' });

      fireEvent.click(card('Pending'));

      await screen.findByRole('heading', { level: 1, name: 'Requests' });
    });
  });

  describe.each<[Role, Dashboard, string]>([
    ['Manager', MANAGER, 'Team attendance today'],
    ['HR Admin', ADMIN, 'Company attendance today'],
  ])('%s', (role, dashboard, attendanceTitle) => {
    beforeEach(() => replyWith(dashboard));

    it(`shows "${attendanceTitle}" as a bar with its three numbers`, async () => {
      renderPage(role);

      await screen.findByRole('heading', { name: attendanceTitle });
      const panel = panelOf(attendanceTitle);
      const { checkedIn, checkedOut, notCheckedIn } = (dashboard as ManagerDashboard).attendance;
      within(panel).getByRole('img', {
        name: `${attendanceTitle}: Checked in ${checkedIn}, Checked out ${checkedOut}, Not checked in ${notCheckedIn}`,
      });
      expect(hrefOf(within(panel).getByRole('link', { name: 'Team attendance' }))).toBe(
        '/attendance#team-attendance',
      );
    });

    it('shows the pending requests per type with a link to the pending requests page', async () => {
      renderPage(role);

      await screen.findByRole('heading', { name: 'Pending requests' });
      const panel = panelOf('Pending requests');
      const { leave, loan, permission } = (dashboard as ManagerDashboard).requests.pending;
      expect(
        within(panel)
          .getAllByRole('listitem')
          .map((item) => item.textContent),
      ).toEqual([`Leave${leave}`, `Loan${loan}`, `Permission${permission}`]);
      expect(hrefOf(within(panel).getByRole('link', { name: 'View all' }))).toBe(
        '/requests/pending',
      );
    });

    it('links the present, pending and not checked in cards', async () => {
      renderPage(role);
      await screen.findByRole('heading', { name: 'Pending requests' });

      expect(hrefOf(card('Present today'))).toBe('/attendance#team-attendance');
      expect(hrefOf(card('Pending requests'))).toBe('/requests/pending');
      expect(hrefOf(card('Not checked in'))).toBe('/attendance#team-attendance');
      expect(screen.queryByText('Latest net pay')).toBeNull();
      expect(hrefOf(within(hero()).getByRole('link', { name: 'Review requests' }))).toBe(
        '/requests/pending',
      );
    });

    it('opens the team attendance from the Present today card', async () => {
      renderPage(role);
      await screen.findByRole('heading', { name: 'Pending requests' });

      fireEvent.click(card('Present today'));

      await screen.findByRole('heading', { name: 'Team attendance' });
    });

    it('opens the pending requests page from the Pending requests card', async () => {
      renderPage(role);
      await screen.findByRole('heading', { name: 'Pending requests' });

      fireEvent.click(card('Pending requests'));

      await screen.findByRole('heading', {
        level: 1,
        name: 'Pending Requests',
      });
    });
  });

  it('shows the Manager the team summary without links to HR Admin pages', async () => {
    replyWith(MANAGER);
    renderPage('Manager');

    await within(hero()).findByText(
      '4 requests are waiting for a decision, and 4 of 6 employees checked in today.',
    );
    const team = card('Team members');
    expect(hrefOf(team)).toBe('/attendance#team-attendance');
    within(team).getByText('6', { selector: '.sr-only' });
    within(card('Present today')).getByText('67%', { selector: '.sr-only' });
    within(card('Present today')).getByText('4 of 6 checked in');
    within(card('Not checked in')).getByText('1 already checked out');
    expect(hrefOf(within(hero()).getByRole('link', { name: 'My attendance' }))).toBe('/attendance');
    expect(screen.queryByRole('link', { name: 'Add employee' })).toBeNull();
    expect(
      screen.getAllByRole('link').filter((link) => hrefOf(link)?.startsWith('/employees')),
    ).toHaveLength(0);
  });

  it('shows the HR Admin the company cards and the Add employee action', async () => {
    replyWith(ADMIN);
    renderPage('HR Admin');

    await within(hero()).findByText(
      '1 request is waiting for a decision, and 34 of 40 employees checked in today.',
    );
    expect(hrefOf(card('Active employees'))).toBe('/employees');
    within(card('Pending requests')).getByText('Waiting for a decision');
    expect(hrefOf(within(hero()).getByRole('link', { name: 'Add employee' }))).toBe(
      '/employees/new',
    );

    fireEvent.click(within(hero()).getByRole('link', { name: 'Add employee' }));

    await screen.findByRole('heading', { level: 1, name: 'Add employee' });
  });

  it('shows empty panels and calm hints when nothing is waiting or nobody is active', async () => {
    replyWith({
      ...ADMIN,
      attendance: {
        totalEmployees: 0,
        checkedIn: 0,
        checkedOut: 0,
        notCheckedIn: 0,
      },
      requests: { pending: { total: 0, leave: 0, loan: 0, permission: 0 } },
    });
    renderPage('HR Admin');

    await within(hero()).findByText(
      'No requests are waiting for a decision, and 0 of 0 employees checked in today.',
    );
    screen.getByRole('heading', { name: 'No active employees' });
    screen.getByRole('heading', { name: 'No pending requests' });
    within(card('Present today')).getByText('0%', { selector: '.sr-only' });
    within(card('Pending requests')).getByText('Nothing is waiting');
  });
});
