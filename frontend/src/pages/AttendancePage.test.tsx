import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import type { Role } from '../auth/AuthContext';

const DATE = '2026-03-10';
const NONE = { attendanceDate: DATE, checkInTime: null, checkOutTime: null, workingHours: null };
const CHECKED_IN = {
  attendanceId: 5,
  attendanceDate: DATE,
  checkInTime: '08:30:15',
  checkOutTime: null,
  workingHours: null,
};
// 08:30:15 to 16:45:40 is 8 h 15 min 25 s, 8.26 hours.
const CHECKED_OUT = { ...CHECKED_IN, checkOutTime: '16:45:40', workingHours: 8.26 };

const HOURS_LABEL = /Hours worked today/;

type Reply = () => Response | Promise<Response>;

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

// Never answers, so a request stays loading.
const pending: Reply = () => new Promise<Response>(() => {});

const fetchMock = vi.fn<typeof fetch>();
let replies: Record<string, Reply>;
// Replies for GET /api/attendance/today, one per call; the last one repeats.
let todayReplies: Reply[];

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
    <MemoryRouter initialEntries={['/attendance']}>
      <App />
    </MemoryRouter>,
  );
}

const todayPanel = () =>
  screen.getByRole('heading', { name: 'Today' }).closest('section') as HTMLElement;

const callsTo = (method: string, url: string) =>
  fetchMock.mock.calls.filter(([callUrl, init]) => (init?.method ?? 'GET') === method && callUrl === url);

describe('AttendancePage', () => {
  beforeEach(() => {
    todayReplies = [() => json(NONE)];
    replies = {
      'GET /api/attendance/today': () => (todayReplies.length > 1 ? todayReplies.shift()! : todayReplies[0])(),
    };
    fetchMock.mockReset();
    fetchMock.mockImplementation(async (url, init) => replies[`${init?.method ?? 'GET'} ${url}`]());
    vi.stubGlobal('fetch', fetchMock);
  });

  it('shows a loading state, then the page title and the date of today', async () => {
    todayReplies = [pending];
    renderPage();

    screen.getByRole('heading', { level: 1, name: 'Attendance' });
    screen.getByRole('status');
    screen.getByText('Loading...');
    expect(screen.queryByRole('button', { name: 'Check in' })).toBeNull();
  });

  describe('the three states', () => {
    it('shows "Not checked in" and the Check in button', async () => {
      renderPage();

      await screen.findByText('Not checked in');
      const panel = todayPanel();
      within(panel).getByText(/^Tuesday,? 10 March 2026$/);
      within(panel).getByText('No check-in recorded today.');
      within(panel).getByRole('button', { name: 'Check in' });
      expect(within(panel).queryByRole('button', { name: 'Check out' })).toBeNull();
    });

    it('shows "Checked in at HH:MM" and the Check out button', async () => {
      todayReplies = [() => json(CHECKED_IN)];
      renderPage();

      await screen.findByText('Checked in at 08:30');
      const panel = todayPanel();
      within(panel).getByRole('button', { name: 'Check out' });
      expect(within(panel).queryByRole('button', { name: 'Check in' })).toBeNull();
    });

    it('shows "Checked out at HH:MM" without a button and with a note', async () => {
      todayReplies = [() => json(CHECKED_OUT)];
      renderPage();

      await screen.findByText('Checked out at 16:45');
      const panel = todayPanel();
      within(panel).getByText('Checked in at 08:30');
      within(panel).getByText('You have checked out for today.');
      expect(within(panel).queryByRole('button')).toBeNull();
    });
  });

  describe('hours worked today', () => {
    it.each([
      [NONE, 'Not checked in'],
      [CHECKED_IN, 'Checked in at 08:30'],
    ])('shows nothing before the check-out (%#)', async (today, state) => {
      todayReplies = [() => json(today)];
      renderPage();

      await screen.findByText(state);
      expect(within(todayPanel()).queryByText(HOURS_LABEL)).toBeNull();
      expect(within(todayPanel()).queryByText(/\d+ min$/)).toBeNull();
    });

    it.each([
      [7.5, '7 h 30 min'],
      [7.53, '7 h 32 min'],
      [8, '8 h 0 min'],
      [8.26, '8 h 16 min'],
      [1, '1 h 0 min'],
    ])('shows %s hours as "%s" after the check-out', async (workingHours, text) => {
      todayReplies = [() => json({ ...CHECKED_OUT, workingHours })];
      renderPage();

      await screen.findByText('Checked out at 16:45');
      const panel = todayPanel();
      within(panel).getByText(HOURS_LABEL);
      expect(within(panel).getByText(text).tagName).toBe('STRONG');
    });

    it.each([
      [0.75, '45 min'],
      [0.5, '30 min'],
      [0.02, '1 min'],
      [0, '0 min'],
    ])('shows only minutes under one hour: %s as "%s"', async (workingHours, text) => {
      todayReplies = [() => json({ ...CHECKED_OUT, workingHours })];
      renderPage();

      await screen.findByText('Checked out at 16:45');
      within(todayPanel()).getByText(text);
      expect(within(todayPanel()).queryByText(/\d+ h /)).toBeNull();
    });

    it('appears on the card right after checking out', async () => {
      replies['POST /api/attendance/check-out'] = () =>
        json({ ...CHECKED_OUT, workingHours: 7.5 });
      todayReplies = [() => json(CHECKED_IN), () => json({ ...CHECKED_OUT, workingHours: 7.5 })];
      renderPage();

      fireEvent.click(await screen.findByRole('button', { name: 'Check out' }));

      await screen.findByText('Checked out at 16:45.');
      within(todayPanel()).getByText(HOURS_LABEL);
      within(todayPanel()).getByText('7 h 30 min');
    });
  });

  it('checks in: loading on the button, a success message and a refreshed card', async () => {
    let answer!: (response: Response) => void;
    replies['POST /api/attendance/check-in'] = () =>
      new Promise<Response>((resolve) => {
        answer = resolve;
      });
    todayReplies = [() => json(NONE), () => json(CHECKED_IN)];
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Check in' }));

    const busy = screen.getByRole('button', { name: 'Checking in...' });
    expect(busy.hasAttribute('disabled')).toBe(true);
    expect(busy.getAttribute('aria-busy')).toBe('true');

    answer(json(CHECKED_IN, 201));

    await screen.findByText('Checked in at 08:30.');
    within(todayPanel()).getByText('Checked in at 08:30');
    within(todayPanel()).getByRole('button', { name: 'Check out' });

    // No body: the user and the time come from the server.
    const [[, init]] = callsTo('POST', '/api/attendance/check-in');
    expect(init?.body).toBeUndefined();
    expect(callsTo('GET', '/api/attendance/today')).toHaveLength(2);
  });

  it('checks out and shows the success message and the checked-out card', async () => {
    replies['POST /api/attendance/check-out'] = () => json(CHECKED_OUT);
    todayReplies = [() => json(CHECKED_IN), () => json(CHECKED_OUT)];
    renderPage('Manager');

    fireEvent.click(await screen.findByRole('button', { name: 'Check out' }));

    await screen.findByText('Checked out at 16:45.');
    within(todayPanel()).getByText('Checked out at 16:45');
    within(todayPanel()).getByText('You have checked out for today.');
    expect(within(todayPanel()).queryByRole('button')).toBeNull();
  });

  describe('a 409 from the server (for example the page is open in two tabs)', () => {
    it('on check-in shows the message and reloads the card', async () => {
      replies['POST /api/attendance/check-in'] = () =>
        json({ statusCode: 409, message: 'You have already checked in today', error: 'Conflict' }, 409);
      todayReplies = [() => json(NONE), () => json(CHECKED_IN)];
      renderPage();

      fireEvent.click(await screen.findByRole('button', { name: 'Check in' }));

      const alert = await screen.findByRole('alert');
      within(alert).getByText('You have already checked in today');
      await within(todayPanel()).findByText('Checked in at 08:30');
      within(todayPanel()).getByRole('button', { name: 'Check out' });
      expect(within(todayPanel()).queryByRole('button', { name: 'Check in' })).toBeNull();
      expect(screen.queryByText(/^Checked in at 08:30\.$/)).toBeNull();
      expect(callsTo('GET', '/api/attendance/today')).toHaveLength(2);
    });

    it('on check-out shows the message and reloads the card', async () => {
      replies['POST /api/attendance/check-out'] = () =>
        json({ statusCode: 409, message: 'You have already checked out today', error: 'Conflict' }, 409);
      todayReplies = [() => json(CHECKED_IN), () => json(CHECKED_OUT)];
      renderPage('HR Admin');

      fireEvent.click(await screen.findByRole('button', { name: 'Check out' }));

      const alert = await screen.findByRole('alert');
      within(alert).getByText('You have already checked out today');
      await within(todayPanel()).findByText('Checked out at 16:45');
      within(todayPanel()).getByText('You have checked out for today.');
      expect(within(todayPanel()).queryByRole('button')).toBeNull();
      expect(screen.queryByText(/^Checked out at 16:45\.$/)).toBeNull();
      expect(callsTo('GET', '/api/attendance/today')).toHaveLength(2);
    });
  });

  it('shows a 400 from the server and refreshes the card', async () => {
    replies['POST /api/attendance/check-out'] = () =>
      json({ statusCode: 400, message: 'You must check in before you check out' }, 400);
    todayReplies = [() => json(CHECKED_IN), () => json(NONE)];
    renderPage('Manager');

    fireEvent.click(await screen.findByRole('button', { name: 'Check out' }));

    const alert = await screen.findByRole('alert');
    within(alert).getByText('You must check in before you check out');
    await within(todayPanel()).findByText('Not checked in');
    within(todayPanel()).getByRole('button', { name: 'Check in' });
  });

  it('shows an error state with a retry when today cannot be loaded', async () => {
    todayReplies = [
      () => json({ statusCode: 500, message: 'Internal server error' }, 500),
      () => json(NONE),
    ];
    renderPage();

    const alert = await screen.findByRole('alert');
    within(alert).getByText("Could not load today's attendance");
    within(alert).getByText('Internal server error');

    fireEvent.click(within(alert).getByRole('button', { name: 'Try again' }));

    await screen.findByText('Not checked in');
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
