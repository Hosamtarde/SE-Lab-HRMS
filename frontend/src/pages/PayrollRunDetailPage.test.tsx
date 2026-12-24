import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { AuthProvider } from '../auth/AuthContext';
import {
  fetchMock,
  json,
  mockApi,
  never,
  OMAR_SLIP,
  PAYSLIP,
  renderRoute,
  type Reply,
} from '../test/payroll';
import { PayrollRunDetailPage } from './PayrollRunDetailPage';

const PATH = '/payroll/runs/:month';

function renderPage(month: string, reply: Reply = () => json([PAYSLIP, OMAR_SLIP])) {
  mockApi({ [`GET /api/payroll?month=${month}`]: reply });
  renderRoute('HR Admin', `/payroll/runs/${month}`, { [PATH]: <PayrollRunDetailPage /> });
}

describe('PayrollRunDetailPage', () => {
  it('shows a loading state first', () => {
    renderPage('2026-11', never);

    screen.getByText('Loading...');
  });

  it('lists the payslips of the month by name with the exact totals', async () => {
    renderPage('2026-11');

    screen.getByRole('heading', { level: 1, name: 'Payroll for November 2026' });
    const table = await screen.findByRole('table', { name: 'Payroll for November 2026' });
    screen.getByText('Employees: 2 · Net: ₪7,630.00');
    expect(
      within(table)
        .getAllByRole('rowheader')
        .map((cell) => cell.textContent),
    ).toEqual(['OKOmar KhalilSales Agent', 'SASara AhmadSoftware Developer']);
    expect(screen.getByRole('link', { name: 'Sara Ahmad' }).getAttribute('href')).toBe(
      '/payroll/payslips/41',
    );
    expect(screen.getByRole('link', { name: 'All runs' }).getAttribute('href')).toBe('/payroll');
  });

  it('searches the employees of the run', async () => {
    renderPage('2026-11');
    await screen.findByRole('table');

    fireEvent.change(screen.getByRole('searchbox', { name: 'Search employees' }), {
      target: { value: 'sara' },
    });

    await waitFor(() => expect(screen.queryByRole('link', { name: 'Omar Khalil' })).toBeNull());
    screen.getByRole('link', { name: 'Sara Ahmad' });

    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'nobody' } });
    await screen.findByRole('heading', { name: 'No payslips' });
  });

  it('shows the message of a finished run', async () => {
    mockApi({ 'GET /api/payroll?month=2026-11': () => json([PAYSLIP]) });
    render(
      <AuthProvider>
        <MemoryRouter
          initialEntries={[
            { pathname: '/payroll/runs/2026-11', state: { notice: 'Payroll was issued.' } },
          ]}
        >
          <Routes>
            <Route path={PATH} element={<PayrollRunDetailPage />} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>,
    );

    within(await screen.findByRole('status')).getByText('Payroll was issued.');
  });

  it.each(['2026-13', 'november'])(
    'shows a not found state for the month %s without a call',
    (month) => {
      renderPage(month);

      screen.getByRole('heading', { name: 'No payslips for this month' });
      expect(fetchMock).not.toHaveBeenCalled();
    },
  );

  it('shows a not found state for a month without payslips', async () => {
    renderPage('2026-01', () => json([]));

    await screen.findByRole('heading', { name: 'No payslips for this month' });
  });

  it('shows an error with a retry', async () => {
    const replies = [
      () => json({ statusCode: 500, message: 'Internal server error' }, 500),
      () => json([PAYSLIP]),
    ];
    renderPage('2026-11', () => replies.shift()!());

    const alert = await screen.findByRole('alert');
    fireEvent.click(within(alert).getByRole('button', { name: 'Try again' }));

    await screen.findByRole('table');
  });
});
