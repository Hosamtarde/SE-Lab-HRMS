import { fireEvent, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { json, mockApi, never, renderRoute, RUNS } from '../test/payroll';
import { PayrollRunsPage } from './PayrollRunsPage';

const renderPage = () => renderRoute('HR Admin', '/payroll', { '/payroll': <PayrollRunsPage /> });
const card = (label: string) => screen.getByText(label).parentElement as HTMLElement;

describe('PayrollRunsPage', () => {
  it('shows a loading state first', () => {
    mockApi({ 'GET /api/payroll/runs': never });
    renderPage();

    screen.getByText('Loading...');
  });

  it('shows the latest run in four cards and every run in a table', async () => {
    mockApi({ 'GET /api/payroll/runs': () => json(RUNS) });
    renderPage();

    const table = await screen.findByRole('table', { name: 'Payroll runs' });
    within(card('Latest run net')).getByText('7630', { selector: '.sr-only' });
    within(card('Employees in latest run')).getByText('2', { selector: '.sr-only' });
    within(card('Average net per employee')).getByText('3815', { selector: '.sr-only' });
    within(card('Runs')).getByText('2', { selector: '.sr-only' });

    const rows = within(table).getAllByRole('row').slice(1);
    expect(
      within(rows[0])
        .getAllByRole('cell')
        .map((cell) => cell.textContent),
    ).toEqual(['2', '1 of 2', '₪7,500.10', '₪250.10', '₪120.20', '₪7,630.00']);
    expect(within(rows[1]).getByRole('link', { name: 'October 2026' }).getAttribute('href')).toBe(
      '/payroll/runs/2026-10',
    );
  });

  it('offers Run payroll and the payroll tabs with the runs tab current', async () => {
    mockApi({ 'GET /api/payroll/runs': () => json(RUNS) });
    renderPage();

    await screen.findByRole('table');
    expect(screen.getByRole('link', { name: 'Run payroll' }).getAttribute('href')).toBe(
      '/payroll/run',
    );
    const tabs = screen.getByRole('navigation', { name: 'Payroll' });
    expect(
      within(tabs)
        .getAllByRole('link')
        .map((link) => link.textContent),
    ).toEqual(['Payroll runs', 'Payslips', 'My payslips']);
    expect(
      within(tabs).getByRole('link', { name: 'Payroll runs' }).getAttribute('aria-current'),
    ).toBe('page');
  });

  it('opens a run from its row', async () => {
    mockApi({ 'GET /api/payroll/runs': () => json(RUNS) });
    renderPage();

    fireEvent.click(await screen.findByRole('link', { name: 'November 2026' }));

    screen.getByText('At /payroll/runs/2026-11');
  });

  it('shows an empty state that offers the first run', async () => {
    mockApi({ 'GET /api/payroll/runs': () => json([]) });
    renderPage();

    await screen.findByRole('heading', { name: 'No payroll runs yet' });
    expect(screen.getAllByRole('link', { name: 'Run payroll' })).toHaveLength(2);
    expect(screen.queryByText('Latest run net')).toBeNull();
  });

  it('shows an error with a retry', async () => {
    const replies = [
      () => json({ statusCode: 500, message: 'Internal server error' }, 500),
      () => json(RUNS),
    ];
    mockApi({ 'GET /api/payroll/runs': () => replies.shift()!() });
    renderPage();

    const alert = await screen.findByRole('alert');
    within(alert).getByText('Could not load the payroll runs');
    fireEvent.click(within(alert).getByRole('button', { name: 'Try again' }));

    await screen.findByRole('table');
  });

  it('sorts the runs by month and net from the headers and counts them', async () => {
    mockApi({ 'GET /api/payroll/runs': () => json(RUNS) });
    renderPage();
    const table = await screen.findByRole('table', { name: 'Payroll runs' });
    const months = () =>
      within(table)
        .getAllByRole('rowheader')
        .map((cell) => cell.textContent);

    expect(months()).toEqual(['November 2026', 'October 2026']);
    expect(screen.getByRole('columnheader', { name: 'Month' }).getAttribute('aria-sort')).toBe(
      'descending',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Net' }));
    expect(months()).toEqual(['October 2026', 'November 2026']);
    fireEvent.click(screen.getByRole('button', { name: 'Net' }));
    expect(months()).toEqual(['November 2026', 'October 2026']);
    fireEvent.click(screen.getByRole('button', { name: 'Month' }));
    expect(months()).toEqual(['October 2026', 'November 2026']);
    screen.getByText('2 payroll runs');
  });
});
