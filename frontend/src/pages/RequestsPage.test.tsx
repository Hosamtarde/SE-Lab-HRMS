import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import type { RequestItem } from '../api/requests';
import type { Role } from '../auth/AuthContext';

const TODAY = new Date(2026, 2, 10, 9, 0, 0);

const LEAVE: RequestItem = {
  requestId: 41,
  type: 'leave',
  leaveType: 'Annual',
  startDate: '2026-03-15',
  endDate: '2026-03-17',
  reason: 'Family trip',
  requestStatus: 'Pending',
  createdAt: '2026-03-10T08:00:00.000Z',
};
const LOAN: RequestItem = {
  requestId: 7,
  type: 'loan',
  loanAmount: 1500.5,
  reason: 'Car repair',
  requestStatus: 'Approved',
  createdAt: '2026-03-09T08:00:00.000Z',
};
const PERMISSION: RequestItem = {
  requestId: 3,
  type: 'permission',
  permissionDate: '2026-03-12',
  startTime: '10:00:00',
  endTime: '12:30:00',
  reason: 'Doctor visit',
  requestStatus: 'Rejected',
  createdAt: '2026-03-08T08:00:00.000Z',
};

type Reply = () => Response | Promise<Response>;

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

const pending: Reply = () => new Promise<Response>(() => {});

const fetchMock = vi.fn<typeof fetch>();
let replies: Record<string, Reply>;
let mineReplies: Reply[];

function renderPage(role: Role = 'Employee') {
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
    <MemoryRouter initialEntries={['/requests']}>
      <App />
    </MemoryRouter>,
  );
}

const callsTo = (method: string, url: string) =>
  fetchMock.mock.calls.filter(
    ([callUrl, init]) => (init?.method ?? 'GET') === method && callUrl === url,
  );

const bodyOf = (call: Parameters<typeof fetch>) => JSON.parse(String(call[1]?.body));

const listPanel = () =>
  screen.getByRole('heading', { name: 'My requests' }).closest('section') as HTMLElement;

function chooseType(label: 'Leave' | 'Loan' | 'Permission') {
  fireEvent.change(screen.getByLabelText('Request type'), {
    target: { value: label.toLowerCase() },
  });
}

function fill(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

const submit = () => fireEvent.click(screen.getByRole('button', { name: 'Submit request' }));

function errorOf(label: string): string | null {
  const id = screen.getByLabelText(label).getAttribute('aria-describedby');
  return id ? (document.getElementById(id)?.textContent ?? null) : null;
}

describe('RequestsPage', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(TODAY);
    mineReplies = [() => json([])];
    replies = {
      'GET /api/requests/mine': () =>
        (mineReplies.length > 1 ? mineReplies.shift()! : mineReplies[0])(),
    };
    fetchMock.mockReset();
    fetchMock.mockImplementation(async (url, init) => replies[`${init?.method ?? 'GET'} ${url}`]());
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('is in the navigation of every role and starts with the page title', async () => {
    for (const role of ['Employee', 'Manager', 'HR Admin'] as Role[]) {
      renderPage(role);
      screen.getByRole('heading', { level: 1, name: 'Requests' });
      const nav = screen.getByRole('navigation', { name: 'Main navigation' });
      expect(within(nav).getByRole('link', { name: 'Requests' }).getAttribute('href')).toBe(
        '/requests',
      );
      await screen.findByText('No requests yet');
      cleanup();
      localStorage.clear();
    }
  });

  describe('type selector', () => {
    it('shows the leave form first', async () => {
      renderPage();

      expect((screen.getByLabelText('Request type') as HTMLSelectElement).value).toBe('leave');
      screen.getByLabelText('Leave type');
      screen.getByLabelText('Start date');
      screen.getByLabelText('End date');
      screen.getByLabelText('Reason');
      expect(screen.queryByLabelText('Amount')).toBeNull();
      await screen.findByText('No requests yet');
    });

    it('shows the loan form', async () => {
      renderPage();
      chooseType('Loan');

      screen.getByLabelText('Amount');
      screen.getByLabelText('Reason');
      expect(screen.queryByLabelText('Leave type')).toBeNull();
      expect(screen.queryByLabelText('Start time')).toBeNull();
      await screen.findByText('No requests yet');
    });

    it('shows the permission form', async () => {
      renderPage();
      chooseType('Permission');

      screen.getByLabelText('Date');
      screen.getByLabelText('Start time');
      screen.getByLabelText('End time');
      screen.getByLabelText('Reason');
      expect(screen.queryByLabelText('Amount')).toBeNull();
      await screen.findByText('No requests yet');
    });

    it('clears the errors of the previous type', async () => {
      renderPage();
      submit();
      expect(errorOf('Reason')).toBe('Reason is required.');

      chooseType('Loan');

      expect(errorOf('Reason')).toBeNull();
      expect(errorOf('Amount')).toBeNull();
      await screen.findByText('No requests yet');
    });
  });

  describe('validation', () => {
    it('shows the required fields of a leave request and sends nothing', async () => {
      renderPage();
      submit();

      expect(errorOf('Leave type')).toBe('Leave type is required.');
      expect(errorOf('Start date')).toBe('Start date is required.');
      expect(errorOf('End date')).toBe('End date is required.');
      expect(errorOf('Reason')).toBe('Reason is required.');
      expect(callsTo('POST', '/api/requests/leave')).toHaveLength(0);
      await screen.findByText('No requests yet');
    });

    it('rejects a leave in the past and an end date before the start date', async () => {
      renderPage();
      fill('Leave type', 'Annual');
      fill('Start date', '2026-03-09');
      fill('End date', '2026-03-12');
      fill('Reason', 'Trip');
      submit();
      expect(errorOf('Start date')).toBe('Start date cannot be in the past.');

      fill('Start date', '2026-03-15');
      fill('End date', '2026-03-14');
      submit();
      expect(errorOf('Start date')).toBeNull();
      expect(errorOf('End date')).toBe('End date cannot be before the start date.');
      expect(callsTo('POST', '/api/requests/leave')).toHaveLength(0);
      await screen.findByText('No requests yet');
    });

    it('rejects a reason over 500 characters and a leave type over 30', async () => {
      renderPage();
      fill('Leave type', 'a'.repeat(31));
      fill('Reason', 'a'.repeat(501));
      submit();

      expect(errorOf('Leave type')).toBe('Leave type must be at most 30 characters.');
      expect(errorOf('Reason')).toBe('Reason must be at most 500 characters.');
      await screen.findByText('No requests yet');
    });

    it.each([
      ['', 'Amount is required.'],
      ['0', 'Amount must be greater than 0.'],
      ['10.555', 'Enter an amount with at most 2 decimals.'],
      ['100000000', 'Amount must not be greater than 99,999,999.99.'],
    ])('rejects the loan amount "%s"', async (amount, message) => {
      renderPage();
      chooseType('Loan');
      fill('Amount', amount);
      fill('Reason', 'Car repair');
      submit();

      expect(errorOf('Amount')).toBe(message);
      expect(callsTo('POST', '/api/requests/loan')).toHaveLength(0);
      await screen.findByText('No requests yet');
    });

    it('rejects a permission in the past and a start time that is not earlier', async () => {
      renderPage();
      chooseType('Permission');
      fill('Date', '2026-03-09');
      fill('Start time', '12:30');
      fill('End time', '12:30');
      fill('Reason', 'Doctor visit');
      submit();

      expect(errorOf('Date')).toBe('Date cannot be in the past.');
      expect(errorOf('End time')).toBe('End time must be later than the start time.');
      expect(callsTo('POST', '/api/requests/permission')).toHaveLength(0);
      await screen.findByText('No requests yet');
    });
  });

  describe('submit', () => {
    it('sends a leave request, shows the success message, resets the form and reloads the list', async () => {
      mineReplies = [() => json([]), () => json([LEAVE])];
      let answer!: (response: Response) => void;
      replies['POST /api/requests/leave'] = () =>
        new Promise<Response>((resolve) => {
          answer = resolve;
        });
      renderPage();
      await screen.findByText('No requests yet');

      fill('Leave type', ' Annual ');
      fill('Start date', '2026-03-10');
      fill('End date', '2026-03-17');
      fill('Reason', 'Family trip');
      submit();

      const button = await screen.findByRole('button', { name: /Submitting/ });
      expect((button as HTMLButtonElement).disabled).toBe(true);
      const [call] = callsTo('POST', '/api/requests/leave');
      expect(bodyOf(call)).toEqual({
        leaveType: 'Annual',
        startDate: '2026-03-10',
        endDate: '2026-03-17',
        reason: 'Family trip',
      });

      answer(json(LEAVE, 201));

      expect((await screen.findByText(/was submitted/)).textContent).toBe(
        'Your leave request was submitted. Its status is Pending.',
      );
      expect((screen.getByLabelText('Leave type') as HTMLInputElement).value).toBe('');
      expect((screen.getByLabelText('Reason') as HTMLInputElement).value).toBe('');
      expect(
        await within(listPanel()).findByText('Annual, 15 Mar 2026 to 17 Mar 2026'),
      ).toBeTruthy();
      expect(callsTo('GET', '/api/requests/mine')).toHaveLength(2);
      expect(screen.getByRole('button', { name: 'Submit request' })).toBeTruthy();
    });

    it('sends the loan amount as a number', async () => {
      replies['POST /api/requests/loan'] = () => json(LOAN, 201);
      renderPage();
      chooseType('Loan');
      fill('Amount', '1500.50');
      fill('Reason', 'Car repair');
      submit();

      await screen.findByText('Your loan request was submitted. Its status is Pending.');
      expect(bodyOf(callsTo('POST', '/api/requests/loan')[0])).toEqual({
        loanAmount: 1500.5,
        reason: 'Car repair',
      });
    });

    it('sends a permission request', async () => {
      replies['POST /api/requests/permission'] = () => json(PERMISSION, 201);
      renderPage();
      chooseType('Permission');
      fill('Date', '2026-03-12');
      fill('Start time', '10:00');
      fill('End time', '12:30');
      fill('Reason', 'Doctor visit');
      submit();

      await screen.findByText('Your permission request was submitted. Its status is Pending.');
      expect(bodyOf(callsTo('POST', '/api/requests/permission')[0])).toEqual({
        permissionDate: '2026-03-12',
        startTime: '10:00',
        endTime: '12:30',
        reason: 'Doctor visit',
      });
    });

    it('shows the server error and keeps the values', async () => {
      replies['POST /api/requests/leave'] = () =>
        json(
          {
            statusCode: 400,
            message: 'The start date cannot be in the past',
            error: 'Bad Request',
          },
          400,
        );
      renderPage();
      await screen.findByText('No requests yet');
      fill('Leave type', 'Annual');
      fill('Start date', '2026-03-10');
      fill('End date', '2026-03-10');
      fill('Reason', 'Family trip');
      submit();

      const alert = await screen.findByRole('alert');
      expect(alert.textContent).toBe('The start date cannot be in the past');
      expect(screen.queryByText(/was submitted/)).toBeNull();
      expect((screen.getByLabelText('Leave type') as HTMLInputElement).value).toBe('Annual');
      expect(callsTo('GET', '/api/requests/mine')).toHaveLength(1);
    });

    it('joins a list of server messages', async () => {
      replies['POST /api/requests/loan'] = () =>
        json(
          {
            statusCode: 400,
            message: ['reason is required', 'loanAmount must be greater than 0'],
          },
          400,
        );
      renderPage();
      chooseType('Loan');
      fill('Amount', '10');
      fill('Reason', 'Car');
      submit();

      expect((await screen.findByRole('alert')).textContent).toBe(
        'reason is required, loanAmount must be greater than 0',
      );
    });
  });

  describe('My requests', () => {
    it('shows a loading state', () => {
      mineReplies = [pending];
      renderPage();

      within(listPanel()).getByRole('status');
      within(listPanel()).getByText('Loading...');
    });

    it('shows an empty state', async () => {
      renderPage();

      expect(await within(listPanel()).findByText('No requests yet')).toBeTruthy();
      expect(within(listPanel()).queryByRole('table')).toBeNull();
    });

    it('shows an error state and loads again on retry', async () => {
      mineReplies = [
        () => json({ statusCode: 500, message: 'Internal server error' }, 500),
        () => json([LOAN]),
      ];
      renderPage();

      const alert = await within(listPanel()).findByRole('alert');
      within(alert).getByText('Could not load your requests');
      within(alert).getByText('Internal server error');

      fireEvent.click(within(alert).getByRole('button', { name: 'Try again' }));

      expect(await within(listPanel()).findByText('1,500.50')).toBeTruthy();
    });

    it('shows each request with its type, details, status and date', async () => {
      mineReplies = [() => json([LEAVE, LOAN, PERMISSION])];
      renderPage();

      const table = await within(listPanel()).findByRole('table');
      const rows = within(table).getAllByRole('row').slice(1);
      const cells = rows.map((row) =>
        Array.from(row.querySelectorAll('th, td'), (cell) => cell.textContent),
      );
      expect(cells).toEqual([
        ['Leave#41', 'Annual, 15 Mar 2026 to 17 Mar 2026Family trip', 'Pending', '10 Mar 2026'],
        ['Loan#7', '1,500.50Car repair', 'Approved', '9 Mar 2026'],
        ['Permission#3', '12 Mar 2026, 10:00 to 12:30Doctor visit', 'Rejected', '8 Mar 2026'],
      ]);
      within(listPanel()).getByText('3 requests, newest first');
    });

    it('shows Pending as a warning badge', async () => {
      mineReplies = [() => json([LEAVE])];
      renderPage();

      const badge = await within(listPanel()).findByText('Pending');
      expect(badge.className).toContain('bg-warning-bg');
      expect(badge.className).toContain('text-warning');
    });
    it('lists the requests as cards on a phone', async () => {
      vi.stubGlobal('matchMedia', () => ({
        matches: false,
        addEventListener: () => {},
        removeEventListener: () => {},
      }));
      mineReplies = [() => json([LEAVE, LOAN])];
      renderPage();

      const list = await within(listPanel()).findByRole('list', {
        name: 'My requests',
      });
      expect(within(listPanel()).queryByRole('table')).toBeNull();
      const [leave, loan] = within(list).getAllByRole('listitem');
      within(leave).getByText('Annual, 15 Mar 2026 to 17 Mar 2026');
      within(leave).getByText('Pending');
      within(loan).getByText('1,500.50');
    });
  });

  describe('Summary', () => {
    const summary = () =>
      screen.getByRole('heading', { name: 'Summary' }).closest('section') as HTMLElement;
    const valueOf = (term: string) =>
      within(summary()).getByText(term).nextElementSibling?.textContent;

    it('counts the days of a leave', async () => {
      renderPage();
      await screen.findByText('No requests yet');

      expect(valueOf('Request type')).toBe('Leave');
      expect(valueOf('Length')).toBe('Choose the dates');
      fill('Start date', '2026-03-16');
      fill('End date', '2026-03-18');
      expect(valueOf('Length')).toBe('3 days');
      fill('End date', '2026-03-16');
      expect(valueOf('Length')).toBe('1 day');
      fill('End date', '2026-03-10');
      expect(valueOf('Length')).toBe('Choose the dates');
      expect(valueOf('Status after submitting')).toBe('Pending');
    });

    it('shows the amount of a loan', async () => {
      renderPage();
      await screen.findByText('No requests yet');
      chooseType('Loan');

      expect(valueOf('Amount')).toBe('Enter the amount');
      fill('Amount', '2500');
      expect(valueOf('Amount')).toBe('2,500.00');
      fill('Amount', '-3');
      expect(valueOf('Amount')).toBe('Enter the amount');
    });

    it('shows the length of a permission', async () => {
      renderPage();
      await screen.findByText('No requests yet');
      chooseType('Permission');

      expect(valueOf('Length')).toBe('Choose the times');
      fill('Start time', '09:00');
      fill('End time', '11:30');
      expect(valueOf('Length')).toBe('2 h 30 min');
      fill('End time', '09:45');
      expect(valueOf('Length')).toBe('45 min');
      fill('End time', '08:00');
      expect(valueOf('Length')).toBe('Choose the times');
    });
  });
});
