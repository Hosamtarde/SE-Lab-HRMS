import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  callsTo,
  json,
  mockApi,
  never,
  OMAR_SLIP,
  PAYSLIP,
  renderRoute,
  RUNS,
  type Reply,
} from '../test/payroll';
import { AllPayslipsPage } from './AllPayslipsPage';

const DEPARTMENTS = [
  { departmentId: 2, departmentName: 'Information Technology' },
  { departmentId: 4, departmentName: 'Sales' },
];

function renderPage(list: Reply = () => json([PAYSLIP, OMAR_SLIP])) {
  mockApi({
    'GET /api/payroll': list,
    'GET /api/payroll?month=2026-11': () => json([PAYSLIP, OMAR_SLIP]),
    'GET /api/payroll?month=2026-11&departmentId=4': () => json([OMAR_SLIP]),
    'GET /api/payroll/runs': () => json(RUNS),
    'GET /api/departments': () => json(DEPARTMENTS),
  });
  renderRoute('HR Admin', '/payroll/payslips', { '/payroll/payslips': <AllPayslipsPage /> });
}

const rowNames = () =>
  within(screen.getByRole('table', { name: 'All payslips' }))
    .getAllByRole('rowheader')
    .map((cell) => cell.textContent);

describe('AllPayslipsPage', () => {
  it('shows a loading state first', () => {
    renderPage(never);

    screen.getByText('Loading...');
  });

  it('lists every payslip with its month, amounts, status and a link', async () => {
    renderPage();

    await screen.findByRole('table', { name: 'All payslips' });
    expect(rowNames()).toEqual(['SASara AhmadSoftware Developer', 'OKOmar KhalilSales Agent']);
    const omar = screen.getByRole('link', { name: 'Omar Khalil, November 2026' });
    expect(omar.getAttribute('href')).toBe('/payroll/payslips/42');
    const cells = within(omar.closest('tr')!)
      .getAllByRole('cell')
      .map((cell) => cell.textContent);
    expect(cells).toEqual(['November 2026', '₪3,000.10', '₪0.00', 'Paid', '₪3,000.10']);
    const tabs = screen.getByRole('navigation', { name: 'Payroll' });
    expect(within(tabs).getByRole('link', { name: 'Payslips' }).getAttribute('aria-current')).toBe(
      'page',
    );
  });

  it('filters by month and department on the server', async () => {
    renderPage();
    await screen.findByRole('table');
    const month = screen.getByRole('combobox', { name: 'Month' });
    await waitFor(() => expect(within(month).getAllByRole('option')).toHaveLength(3));

    fireEvent.change(month, { target: { value: '2026-11' } });
    await waitFor(() => expect(callsTo('GET', '/api/payroll?month=2026-11')).toHaveLength(1));
    const department = screen.getByRole('combobox', { name: 'Department' });
    expect(
      within(department)
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toEqual(['All departments', 'Information Technology', 'Sales']);
    fireEvent.change(department, { target: { value: '4' } });

    await waitFor(() => expect(rowNames()).toEqual(['OKOmar KhalilSales Agent']));
  });

  it('searches the names in the list', async () => {
    renderPage();
    await screen.findByRole('table');

    fireEvent.change(screen.getByRole('searchbox', { name: 'Search employees' }), {
      target: { value: 'omar' },
    });

    await waitFor(() => expect(rowNames()).toEqual(['OKOmar KhalilSales Agent']));
  });

  it('shows an empty state', async () => {
    renderPage(() => json([]));

    await screen.findByRole('heading', { name: 'No payslips' });
  });

  it('shows an error with a retry', async () => {
    const replies = [
      () => json({ statusCode: 500, message: 'Internal server error' }, 500),
      () => json([PAYSLIP]),
    ];
    renderPage(() => replies.shift()!());

    const alert = await screen.findByRole('alert');
    within(alert).getByText('Could not load the payslips');
    fireEvent.click(within(alert).getByRole('button', { name: 'Try again' }));

    await screen.findByRole('table');
  });

  it('sorts by the employee and the net pay from the column headers', async () => {
    renderPage();
    await screen.findByRole('table', { name: 'All payslips' });

    fireEvent.click(screen.getByRole('button', { name: 'Employee' }));
    expect(rowNames()).toEqual(['OKOmar KhalilSales Agent', 'SASara AhmadSoftware Developer']);
    fireEvent.click(screen.getByRole('button', { name: 'Employee' }));
    expect(rowNames()).toEqual(['SASara AhmadSoftware Developer', 'OKOmar KhalilSales Agent']);
    fireEvent.click(screen.getByRole('button', { name: 'Net' }));
    expect(rowNames()[0]).toBe('OKOmar KhalilSales Agent');
    expect(screen.getByRole('columnheader', { name: 'Net' }).getAttribute('aria-sort')).toBe(
      'ascending',
    );
    screen.getByText('2 payslips');
  });

  it('shows ten payslips per page with a pager', async () => {
    const many = Array.from({ length: 12 }, (_, index) => ({
      ...PAYSLIP,
      payrollId: 100 + index,
      employeeName: `Employee ${String(index + 1).padStart(2, '0')}`,
    }));
    renderPage(() => json(many));
    await screen.findByRole('table', { name: 'All payslips' });

    expect(rowNames()).toHaveLength(10);
    screen.getByText('1–10 of 12');
    fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
    expect(rowNames()).toHaveLength(2);
    screen.getByText('11–12 of 12');
  });
});
