import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import type { NotificationItem } from '../api/notifications';
import type { Role } from '../auth/AuthContext';

const LOAN_REJECTED: NotificationItem = {
  notificationId: 2,
  title: 'Loan request rejected',
  message: 'Your loan request was rejected.',
  notificationType: 'request',
  isRead: false,
  createdAt: '2026-03-10T08:00:00.000Z',
};
const LEAVE_APPROVED: NotificationItem = {
  notificationId: 1,
  title: 'Leave request approved',
  message: 'Your leave request was approved.',
  notificationType: 'request',
  isRead: true,
  createdAt: '2026-03-09T08:00:00.000Z',
};

type Reply = () => Response | Promise<Response>;

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

// Never answers, so a request stays loading.
const never: Reply = () => new Promise<Response>(() => {});

const fetchMock = vi.fn<typeof fetch>();
let replies: Record<string, Reply>;
// Replies for GET /api/notifications, one per call; the last one repeats.
let listReplies: Reply[];
let unread: number;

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
    <MemoryRouter initialEntries={['/notifications']}>
      <App />
    </MemoryRouter>,
  );
}

const callsTo = (method: string, url: string) =>
  fetchMock.mock.calls.filter(
    ([callUrl, init]) => (init?.method ?? 'GET') === method && callUrl === url,
  );

const listPanel = () =>
  screen.getByRole('heading', { name: 'Your notifications' }).closest('section') as HTMLElement;

const itemOf = (title: string) => within(listPanel()).getByText(title).closest('li') as HTMLElement;

const mainNav = () => screen.getByRole('navigation', { name: 'Main navigation' });

describe('NotificationsPage', () => {
  beforeEach(() => {
    unread = 1;
    listReplies = [() => json([LOAN_REJECTED, LEAVE_APPROVED])];
    replies = {
      'GET /api/notifications': () =>
        (listReplies.length > 1 ? listReplies.shift()! : listReplies[0])(),
      'GET /api/notifications/unread-count': () => json({ count: unread }),
      'PATCH /api/notifications/2/read': () => {
        unread = 0;
        return json({ ...LOAN_REJECTED, isRead: true });
      },
    };
    fetchMock.mockReset();
    fetchMock.mockImplementation(async (url, init) => replies[`${init?.method ?? 'GET'} ${url}`]());
    vi.stubGlobal('fetch', fetchMock);
  });

  it('starts with the page title and shows the loading state', () => {
    listReplies = [never];
    renderPage();

    screen.getByRole('heading', { level: 1, name: 'Notifications' });
    within(listPanel()).getByRole('status');
    within(listPanel()).getByText('Loading...');
  });

  it('lists the notifications with title, message and date, and highlights the unread one', async () => {
    renderPage();

    await screen.findByText('Loan request rejected');
    within(listPanel()).getByText('1 unread, newest first');
    const items = within(listPanel()).getAllByRole('listitem');
    expect(items).toHaveLength(2);

    const [loan, leave] = items;
    within(loan).getByText('Your loan request was rejected.');
    within(loan).getByText(/10 Mar 2026/);
    within(loan).getByText('Unread');
    within(loan).getByRole('button', { name: 'Mark "Loan request rejected" as read' });
    expect(loan.className).toContain('bg-brand-50');

    within(leave).getByText('Leave request approved');
    within(leave).getByText('Your leave request was approved.');
    within(leave).getByText(/9 Mar 2026/);
    expect(within(leave).queryByText('Unread')).toBeNull();
    expect(within(leave).queryByRole('button')).toBeNull();
    expect(leave.className).not.toContain('bg-brand-50');

    expect(callsTo('GET', '/api/notifications')).toHaveLength(1);
    expect(callsTo('GET', '/api/notifications')[0][1]?.headers).toMatchObject({
      Authorization: 'Bearer abc123',
    });
  });

  it('shows the empty state when there are no notifications', async () => {
    listReplies = [() => json([])];
    unread = 0;
    renderPage();

    await within(listPanel()).findByRole('heading', { name: 'No notifications' });
    expect(within(listPanel()).queryByRole('list')).toBeNull();
  });

  it('shows the error state and loads again on retry', async () => {
    listReplies = [() => json({ message: 'Server down' }, 500), () => json([LEAVE_APPROVED])];
    renderPage();

    const alert = await within(listPanel()).findByRole('alert');
    within(alert).getByText('Could not load notifications');
    within(alert).getByText('Server down');

    fireEvent.click(within(alert).getByRole('button', { name: 'Try again' }));

    await screen.findByText('Leave request approved');
    expect(callsTo('GET', '/api/notifications')).toHaveLength(2);
  });

  it('marks a notification as read with its button and updates the item and the badge', async () => {
    renderPage();
    await within(mainNav()).findByRole('link', { name: 'Notifications 1 unread' });
    await screen.findByText('Loan request rejected');

    fireEvent.click(
      within(itemOf('Loan request rejected')).getByRole('button', {
        name: 'Mark "Loan request rejected" as read',
      }),
    );

    await waitFor(() => expect(within(itemOf('Loan request rejected')).queryByText('Unread')).toBeNull());
    expect(within(itemOf('Loan request rejected')).queryByRole('button')).toBeNull();
    within(listPanel()).getByText('0 unread, newest first');
    expect(callsTo('PATCH', '/api/notifications/2/read')).toHaveLength(1);
    await within(mainNav()).findByRole('link', { name: 'Notifications' });
    expect(callsTo('GET', '/api/notifications/unread-count')).toHaveLength(2);
  });

  it('marks an unread notification as read when the item is clicked', async () => {
    renderPage();
    await screen.findByText('Loan request rejected');

    fireEvent.click(screen.getByText('Your loan request was rejected.'));

    await waitFor(() => expect(within(itemOf('Loan request rejected')).queryByText('Unread')).toBeNull());
    expect(callsTo('PATCH', '/api/notifications/2/read')).toHaveLength(1);
  });

  it('sends nothing when a read notification is clicked', async () => {
    renderPage();
    await screen.findByText('Leave request approved');

    fireEvent.click(screen.getByText('Your leave request was approved.'));

    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'PATCH')).toBe(false);
  });

  it('shows the server error and keeps the item unread when marking fails', async () => {
    replies['PATCH /api/notifications/2/read'] = () =>
      json({ message: 'Notification not found' }, 404);
    renderPage();
    await screen.findByText('Loan request rejected');

    fireEvent.click(
      screen.getByRole('button', { name: 'Mark "Loan request rejected" as read' }),
    );

    const alert = await screen.findByRole('alert');
    within(alert).getByText('Notification not found');
    within(itemOf('Loan request rejected')).getByText('Unread');
    expect(callsTo('GET', '/api/notifications/unread-count')).toHaveLength(1);
  });

  it.each<Role>(['Employee', 'Manager', 'HR Admin'])('is open to %s', async (role) => {
    renderPage(role);

    await screen.findByText('Loan request rejected');
    expect(screen.queryByText('You do not have permission to view this page.')).toBeNull();
  });
});
