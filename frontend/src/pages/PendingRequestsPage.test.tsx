import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import type { PendingRequestItem } from '../api/requests';
import type { Role } from '../auth/AuthContext';

const LEAVE: PendingRequestItem = {
  type: 'leave',
  id: 41,
  employeeId: 12,
  employeeName: 'Sara Ahmad',
  createdAt: '2026-03-10T08:00:00.000Z',
  details: {
    leaveType: 'Annual',
    startDate: '2026-03-15',
    endDate: '2026-03-17',
    reason: 'Family trip',
  },
};
const LOAN: PendingRequestItem = {
  type: 'loan',
  id: 7,
  employeeId: 13,
  employeeName: 'Omar Khalil',
  createdAt: '2026-03-09T08:00:00.000Z',
  details: { loanAmount: 1500.5, reason: 'Car repair' },
};
const PERMISSION: PendingRequestItem = {
  type: 'permission',
  id: 3,
  employeeId: 12,
  employeeName: 'Sara Ahmad',
  createdAt: '2026-03-08T08:00:00.000Z',
  details: {
    permissionDate: '2026-03-12',
    startTime: '10:00:00',
    endTime: '12:30:00',
    reason: 'Doctor visit',
  },
};

type Reply = () => Response | Promise<Response>;

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

const never: Reply = () => new Promise<Response>(() => {});

const fetchMock = vi.fn<typeof fetch>();
let replies: Record<string, Reply>;
let listReplies: Reply[];

function renderPage(role: Role = 'Manager', path = '/requests/pending') {
  localStorage.setItem('token', 'abc123');
  localStorage.setItem(
    'user',
    JSON.stringify({
      userId: 5,
      firstName: 'Team',
      lastName: 'Manager',
      email: 'manager@company.com',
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

const listPanel = () =>
  screen.getByRole('heading', { name: 'Requests to review' }).closest('section') as HTMLElement;

describe('PendingRequestsPage', () => {
  beforeEach(() => {
    listReplies = [() => json([LEAVE, LOAN, PERMISSION])];
    replies = {
      'GET /api/requests/pending': () =>
        (listReplies.length > 1 ? listReplies.shift()! : listReplies[0])(),
    };
    fetchMock.mockReset();
    fetchMock.mockImplementation(async (url, init) => replies[`${init?.method ?? 'GET'} ${url}`]());
    vi.stubGlobal('fetch', fetchMock);
  });

  it('starts with the page title and shows the loading state', () => {
    listReplies = [never];
    renderPage();

    screen.getByRole('heading', { level: 1, name: 'Pending Requests' });
    within(listPanel()).getByRole('status');
    within(listPanel()).getByText('Loading...');
  });

  it('lists the pending requests with type, employee, details, submission date and actions', async () => {
    renderPage();

    await screen.findByText('Annual, 15 Mar 2026 to 17 Mar 2026');
    const panel = listPanel();
    within(panel).getByText('3 requests, newest first');
    const rows = within(panel).getAllByRole('row').slice(1);
    expect(rows).toHaveLength(3);

    const [leave, loan, permission] = rows;
    within(leave).getByText('Leave');
    within(leave).getByRole('rowheader', { name: 'Sara Ahmad' });
    within(leave).getByText('Family trip');
    within(leave).getByText('10 Mar 2026');
    within(leave).getByRole('button', {
      name: 'Approve leave request from Sara Ahmad',
    });
    within(leave).getByRole('button', {
      name: 'Reject leave request from Sara Ahmad',
    });

    within(loan).getByText('Loan');
    within(loan).getByRole('rowheader', { name: 'Omar Khalil' });
    within(loan).getByText('1,500.50');
    within(loan).getByText('Car repair');

    within(permission).getByText('Permission');
    within(permission).getByText('12 Mar 2026, 10:00 to 12:30');
    within(permission).getByText('Doctor visit');

    expect(callsTo('GET', '/api/requests/pending')).toHaveLength(1);
    expect(fetchMock.mock.calls[0][1]?.headers).toMatchObject({
      Authorization: 'Bearer abc123',
    });
  });

  it('lists the requests as cards with Reject before Approve on a phone, and decides from a card', async () => {
    vi.stubGlobal('matchMedia', () => ({
      matches: false,
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
    replies['PATCH /api/requests/leave/41/approve'] = () => json({ ...LEAVE, approvedBy: 5 });
    renderPage();

    const list = await within(listPanel()).findByRole('list', {
      name: 'Requests to review',
    });
    expect(within(listPanel()).queryByRole('table')).toBeNull();
    const cards = within(list).getAllByRole('listitem');
    expect(cards).toHaveLength(3);
    expect(
      within(cards[0])
        .getAllByRole('button')
        .map((button) => button.textContent),
    ).toEqual(['Reject', 'Approve']);

    fireEvent.click(
      within(cards[0]).getByRole('button', {
        name: 'Approve leave request from Sara Ahmad',
      }),
    );

    await screen.findByText('The leave request from Sara Ahmad was approved.');
    expect(within(list).getAllByRole('listitem')).toHaveLength(2);
  });

  it('shows the empty state when nothing is pending', async () => {
    listReplies = [() => json([])];
    renderPage();

    await within(listPanel()).findByText('No pending requests');
    expect(within(listPanel()).queryByRole('table')).toBeNull();
  });

  it('shows the error state when the list cannot be loaded, and retries', async () => {
    listReplies = [() => json({ message: 'Database unavailable' }, 500), () => json([LOAN])];
    renderPage();

    const alert = await within(listPanel()).findByRole('alert');
    within(alert).getByText('Could not load the pending requests');
    within(alert).getByText('Database unavailable');

    fireEvent.click(within(alert).getByRole('button', { name: 'Try again' }));

    await within(listPanel()).findByText('Car repair');
    expect(callsTo('GET', '/api/requests/pending')).toHaveLength(2);
  });

  it.each([
    ['Approve', 'approve', 'approved'],
    ['Reject', 'reject', 'rejected'],
  ])(
    '%s calls the API, removes the row and shows a success message',
    async (button, action, done) => {
      replies[`PATCH /api/requests/leave/41/${action}`] = () =>
        json({ requestId: 41, type: 'leave', approvedBy: 5 });
      renderPage();
      await screen.findByText('Family trip');

      fireEvent.click(
        screen.getByRole('button', {
          name: `${button} leave request from Sara Ahmad`,
        }),
      );

      const message = await screen.findByText(`The leave request from Sara Ahmad was ${done}.`);
      expect(message.closest('[role="status"]')).not.toBeNull();
      expect(screen.queryByText('Family trip')).toBeNull();
      within(listPanel()).getByText('Car repair');
      within(listPanel()).getByText('2 requests, newest first');
      expect(callsTo('PATCH', `/api/requests/leave/41/${action}`)).toHaveLength(1);
      expect(callsTo('GET', '/api/requests/pending')).toHaveLength(1);
    },
  );

  it('calls the route of the type and id of the row', async () => {
    replies['PATCH /api/requests/loan/7/reject'] = () => json({ requestId: 7, type: 'loan' });
    replies['PATCH /api/requests/permission/3/approve'] = () =>
      json({ requestId: 3, type: 'permission' });
    renderPage();
    await screen.findByText('Car repair');

    fireEvent.click(
      screen.getByRole('button', {
        name: 'Reject loan request from Omar Khalil',
      }),
    );
    await waitFor(() => expect(screen.queryByText('Car repair')).toBeNull());
    fireEvent.click(
      screen.getByRole('button', {
        name: 'Approve permission request from Sara Ahmad',
      }),
    );
    await waitFor(() => expect(screen.queryByText('Doctor visit')).toBeNull());

    expect(callsTo('PATCH', '/api/requests/loan/7/reject')).toHaveLength(1);
    expect(callsTo('PATCH', '/api/requests/permission/3/approve')).toHaveLength(1);
    screen.getByText('Family trip');
  });

  it('removes the last row and shows the empty state', async () => {
    listReplies = [() => json([LOAN])];
    replies['PATCH /api/requests/loan/7/approve'] = () => json({ requestId: 7, type: 'loan' });
    renderPage();
    await screen.findByText('Car repair');

    fireEvent.click(
      screen.getByRole('button', {
        name: 'Approve loan request from Omar Khalil',
      }),
    );

    await within(listPanel()).findByText('No pending requests');
  });

  it('disables the actions and shows a spinner while a decision is sent', async () => {
    replies['PATCH /api/requests/leave/41/approve'] = never;
    renderPage();
    await screen.findByText('Family trip');

    const approve = screen.getByRole('button', {
      name: 'Approve leave request from Sara Ahmad',
    });
    fireEvent.click(approve);

    await waitFor(() => expect(approve.getAttribute('aria-busy')).toBe('true'));
    for (const button of within(listPanel()).getAllByRole('button')) {
      expect((button as HTMLButtonElement).disabled).toBe(true);
    }
  });

  it('shows the API error of a 409 and reloads the list', async () => {
    listReplies = [() => json([LEAVE, LOAN]), () => json([LOAN])];
    replies['PATCH /api/requests/leave/41/approve'] = () =>
      json({ statusCode: 409, message: 'This request has already been processed' }, 409);
    renderPage();
    await screen.findByText('Family trip');

    fireEvent.click(
      screen.getByRole('button', {
        name: 'Approve leave request from Sara Ahmad',
      }),
    );

    const alert = await screen.findByRole('alert');
    within(alert).getByText('This request has already been processed');
    await waitFor(() => expect(screen.queryByText('Family trip')).toBeNull());
    within(listPanel()).getByText('Car repair');
    expect(callsTo('GET', '/api/requests/pending')).toHaveLength(2);
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('shows the API error of a 404 and keeps the rows the server still returns', async () => {
    listReplies = [() => json([LEAVE, LOAN])];
    replies['PATCH /api/requests/loan/7/reject'] = () =>
      json({ statusCode: 404, message: 'Request not found' }, 404);
    renderPage();
    await screen.findByText('Car repair');

    fireEvent.click(
      screen.getByRole('button', {
        name: 'Reject loan request from Omar Khalil',
      }),
    );

    await screen.findByText('Request not found');
    await within(listPanel()).findByText('Car repair');
    within(listPanel()).getByText('Family trip');
  });

  it.each<Role>(['Manager', 'HR Admin'])('opens for %s', async (role) => {
    renderPage(role);

    screen.getByRole('heading', { level: 1, name: 'Pending Requests' });
    await screen.findByText('Family trip');
  });

  it('shows the Forbidden page to an Employee and never loads the list', () => {
    renderPage('Employee');

    expect(screen.queryByRole('heading', { name: 'Pending Requests' })).toBeNull();
    within(screen.getByRole('alert')).getByText('Access denied');
    expect(callsTo('GET', '/api/requests/pending')).toHaveLength(0);
  });
});
