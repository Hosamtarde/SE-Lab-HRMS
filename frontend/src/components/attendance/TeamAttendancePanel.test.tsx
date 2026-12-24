import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { TeamAttendanceItem } from '../../api/attendance';
import { TeamAttendancePanel } from './TeamAttendancePanel';

const TODAY = '2026-03-10';

const OMAR: TeamAttendanceItem = {
  userId: 7,
  fullName: 'Omar Khalil',
  departmentName: 'Sales',
  checkInTime: null,
  checkOutTime: null,
  workingHours: null,
  status: 'not_checked_in',
};
const SARA: TeamAttendanceItem = {
  userId: 3,
  fullName: 'Sara Ahmad',
  departmentName: 'Information Technology',
  checkInTime: '08:00:12',
  checkOutTime: '16:30:00',
  workingHours: 8.5,
  status: 'checked_out',
};
const LINA: TeamAttendanceItem = {
  ...OMAR,
  userId: 9,
  fullName: 'Lina Haddad',
  checkInTime: '09:15:00',
  status: 'checked_in',
};

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const fetchMock = vi.fn<typeof fetch>();
let replies: Record<string, () => Response | Promise<Response>>;

function renderPanel(everyone = false) {
  render(<TeamAttendancePanel today={TODAY} everyone={everyone} />);
}

const urls = () => fetchMock.mock.calls.map(([url]) => String(url));

describe('TeamAttendancePanel', () => {
  beforeEach(() => {
    replies = { [`/api/attendance?date=${TODAY}`]: () => json([LINA, OMAR, SARA]) };
    fetchMock.mockReset();
    fetchMock.mockImplementation(async (url) => replies[String(url)]());
    vi.stubGlobal('fetch', fetchMock);
  });

  it('shows a loading state first', () => {
    replies[`/api/attendance?date=${TODAY}`] = () => new Promise<Response>(() => {});
    renderPanel();

    screen.getByText('Loading...');
  });

  it('lists every employee of the day in a table with times, hours and a status badge', async () => {
    renderPanel();

    const table = await screen.findByRole('table', { name: 'Team attendance' });
    const rows = within(table).getAllByRole('row').slice(1);
    expect(rows.map((row) => within(row).getByRole('rowheader').textContent)).toEqual([
      'LHLina HaddadSales',
      'OKOmar KhalilSales',
      'SASara AhmadInformation Technology',
    ]);
    expect(
      within(rows[2])
        .getAllByRole('cell')
        .map((cell) => cell.textContent),
    ).toEqual(['08:00', '16:30', '8 h 30 min', 'Checked out']);
    within(rows[0]).getByText('Checked in');
    within(rows[1]).getByText('Not checked in');
    expect(within(rows[1]).getAllByRole('cell')[0].textContent).toBe('—');
    screen.getByText('Not checked in: 1');
  });

  it('reads another day from the date input', async () => {
    replies['/api/attendance?date=2026-03-09'] = () =>
      json([{ ...OMAR, status: 'checked_in', checkInTime: '07:55:00' }]);
    renderPanel();
    await screen.findByRole('table');

    fireEvent.change(screen.getByLabelText('Day'), { target: { value: '2026-03-09' } });

    await screen.findByText('07:55');
    expect(urls()).toContain('/api/attendance?date=2026-03-09');
    expect((screen.getByLabelText('Day') as HTMLInputElement).max).toBe(TODAY);
  });

  it('ignores a cleared date', async () => {
    renderPanel();
    await screen.findByRole('table');

    fireEvent.change(screen.getByLabelText('Day'), { target: { value: '' } });

    expect((screen.getByLabelText('Day') as HTMLInputElement).value).toBe(TODAY);
  });

  it('shows one employee from the select and keeps every name in it', async () => {
    replies[`/api/attendance?date=${TODAY}&userId=3`] = () => json([SARA]);
    renderPanel();
    await screen.findByRole('table');

    const select = screen.getByRole('combobox', { name: 'Employee' });
    expect(
      within(select)
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toEqual(['All employees', 'Lina Haddad', 'Omar Khalil', 'Sara Ahmad']);
    fireEvent.change(select, { target: { value: '3' } });

    await screen.findByText('Not checked in: 0');
    expect(urls()).toContain(`/api/attendance?date=${TODAY}&userId=3`);
    expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(2);
    expect(within(select).getAllByRole('option')).toHaveLength(4);
  });

  it.each([
    [false, 'No employees in your team'],
    [true, 'No active employees'],
  ])('shows an empty state (everyone: %s)', async (everyone, title) => {
    replies[`/api/attendance?date=${TODAY}`] = () => json([]);
    renderPanel(everyone);

    await screen.findByRole('heading', { name: title });
  });

  it('shows an error with a retry', async () => {
    const replies500 = [
      () => json({ statusCode: 500, message: 'Internal server error' }, 500),
      () => json([SARA]),
    ];
    replies[`/api/attendance?date=${TODAY}`] = () => replies500.shift()!();
    renderPanel();

    const alert = await screen.findByRole('alert');
    within(alert).getByText('Could not load the team attendance');
    fireEvent.click(within(alert).getByRole('button', { name: 'Try again' }));

    await screen.findByRole('table');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('shows a card list below 768px', async () => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })),
    );
    renderPanel();

    const list = await screen.findByRole('list', { name: 'Team attendance' });
    expect(screen.queryByRole('table')).toBeNull();
    expect(within(list).getAllByRole('listitem')).toHaveLength(3);
  });

  it('counts the records and pages through more than ten employees', async () => {
    const many = Array.from({ length: 12 }, (_, index) => ({
      ...OMAR,
      userId: 100 + index,
      fullName: `Employee ${String(index + 1).padStart(2, '0')}`,
    }));
    replies[`/api/attendance?date=${TODAY}`] = () => json(many);
    replies['/api/attendance?date=2026-03-09'] = () => json([SARA]);
    renderPanel(true);
    const table = await screen.findByRole('table');

    expect(within(table).getAllByRole('rowheader')).toHaveLength(10);
    screen.getByText('1–10 of 12');
    fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
    expect(within(table).getAllByRole('rowheader')).toHaveLength(2);

    fireEvent.change(screen.getByLabelText('Day'), { target: { value: '2026-03-09' } });
    await screen.findByText('1 record');
  });
});
