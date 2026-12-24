import { fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Role } from '../auth/AuthContext';
import { json, mockApi, never, OCTOBER, PAYSLIP, renderRoute } from '../test/payroll';
import { MyPayslipsPage } from './MyPayslipsPage';

const LAST_YEAR = { ...OCTOBER, payrollId: 12, salaryMonth: '2025-12', netSalary: 999.99 };

const renderPage = (role: Role = 'Employee') =>
  renderRoute(role, '/payroll/me', { '/payroll/me': <MyPayslipsPage /> });
const card = (label: string) => screen.getByText(label).parentElement as HTMLElement;

describe('MyPayslipsPage', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 24, 9, 0));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows a loading state first', () => {
    mockApi({ 'GET /api/payroll/me': never });
    renderPage();

    screen.getByText('Loading...');
  });

  it('shows the latest payslip and the net of this year, and lists every payslip', async () => {
    mockApi({ 'GET /api/payroll/me': () => json([PAYSLIP, OCTOBER, LAST_YEAR]) });
    renderPage();

    screen.getByRole('heading', { level: 1, name: 'My payslips' });
    const table = await screen.findByRole('table', { name: 'My payslips' });
    const latest = card('Latest payslip · November 2026');
    expect(latest.getAttribute('href')).toBe('/payroll/payslips/41');
    within(latest).getByText('4630', { selector: '.sr-only' });
    within(card('Net this year')).getByText('9130', { selector: '.sr-only' });

    const rows = within(table).getAllByRole('row').slice(1);
    expect(rows.map((row) => within(row).getByRole('rowheader').textContent)).toEqual([
      'November 2026',
      'October 2026',
      'December 2025',
    ]);
    within(rows[0]).getByText('Unpaid');
    within(rows[1]).getByText('Paid');
    expect(screen.queryByRole('navigation', { name: 'Payroll' })).toBeNull();
  });

  it('opens a payslip from its row', async () => {
    mockApi({ 'GET /api/payroll/me': () => json([PAYSLIP]) });
    renderPage('Manager');

    fireEvent.click(await screen.findByRole('link', { name: 'November 2026' }));

    screen.getByText('At /payroll/payslips/41');
  });

  it('shows the payroll tabs to the HR Admin', async () => {
    mockApi({ 'GET /api/payroll/me': () => json([]) });
    renderPage('HR Admin');

    await screen.findByRole('heading', { name: 'No payslips yet' });
    screen.getByRole('heading', { level: 1, name: 'Payroll' });
    const tabs = screen.getByRole('navigation', { name: 'Payroll' });
    expect(
      within(tabs).getByRole('link', { name: 'My payslips' }).getAttribute('aria-current'),
    ).toBe('page');
  });

  it('shows an empty state without cards', async () => {
    mockApi({ 'GET /api/payroll/me': () => json([]) });
    renderPage();

    await screen.findByRole('heading', { name: 'No payslips yet' });
    expect(screen.queryByText('Net this year')).toBeNull();
  });

  it('shows an error with a retry', async () => {
    const replies = [
      () => json({ statusCode: 500, message: 'Internal server error' }, 500),
      () => json([PAYSLIP]),
    ];
    mockApi({ 'GET /api/payroll/me': () => replies.shift()!() });
    renderPage();

    const alert = await screen.findByRole('alert');
    within(alert).getByText('Could not load your payslips');
    fireEvent.click(within(alert).getByRole('button', { name: 'Try again' }));

    await screen.findByRole('table');
  });
});
