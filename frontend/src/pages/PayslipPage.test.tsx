import { fireEvent, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { Role } from '../auth/AuthContext';
import {
  bodyOf,
  callsTo,
  fetchMock,
  json,
  mockApi,
  never,
  OMAR_SLIP,
  PAYSLIP,
  renderRoute,
  type Reply,
} from '../test/payroll';
import { PayslipPage } from './PayslipPage';

const PAID = { ...PAYSLIP, paymentStatus: 'Paid' as const, paidAt: '2026-11-30T10:00:00.000Z' };

function renderPage(role: Role, replies: Record<string, Reply>, id = '41') {
  mockApi(replies);
  renderRoute(role, `/payroll/payslips/${id}`, { '/payroll/payslips/:id': <PayslipPage /> });
}

const hero = () => screen.getByRole('heading', { level: 1 }).closest('section') as HTMLElement;
const amountOf = (label: string) =>
  within(screen.getByRole('heading', { name: 'Payslip for November 2026' }).closest('section')!)
    .getByText(label)
    .closest('div') as HTMLElement;

describe('PayslipPage', () => {
  it('shows a loading state first', () => {
    renderPage('Employee', { 'GET /api/payroll/41': never });

    screen.getByText('Loading...');
  });

  it('shows the payslip with its earnings, deductions and net', async () => {
    renderPage('Employee', { 'GET /api/payroll/41': () => json(PAYSLIP) });

    await screen.findByRole('heading', { level: 1, name: 'Sara Ahmad' });
    within(hero()).getByText('Issued November 28, 2026');
    within(hero()).getByText('Software Developer · Information Technology');
    within(hero()).getByText('November 2026');
    within(hero()).getByText('Unpaid');
    expect(amountOf('Total earnings').textContent).toBe('Total earnings₪4,750.10');
    expect(amountOf('Total deductions').textContent).toBe('Total deductions₪120.20');
    expect(screen.getAllByText('₪4,629.90').length).toBeGreaterThanOrEqual(2);
    screen.getByText('Not paid yet');
    expect(screen.getByRole('link', { name: 'My payslips' }).getAttribute('href')).toBe(
      '/payroll/me',
    );
    expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Mark as paid' })).toBeNull();
  });

  it('edits an unpaid payslip and shows the net from the server', async () => {
    renderPage('HR Admin', {
      'GET /api/payroll/41': () => json(PAYSLIP),
      'PATCH /api/payroll/41': () => json({ ...PAYSLIP, bonuses: 300, netSalary: 4679.8 }),
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Edit' }));

    const dialog = screen.getByRole('dialog', { name: 'Edit payslip' });
    within(dialog).getByText('The net is recalculated as basic + bonuses − deductions.');
    expect((within(dialog).getByLabelText('Basic salary') as HTMLInputElement).value).toBe('4500');
    fireEvent.change(within(dialog).getByLabelText('Basic salary'), {
      target: { value: '4500.00' },
    });
    fireEvent.change(within(dialog).getByLabelText('Bonuses'), { target: { value: '300' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));

    within(await screen.findByRole('status')).getByText('Payslip updated');
    expect(bodyOf('PATCH', '/api/payroll/41')).toEqual({
      basicSalary: 4500,
      bonuses: 300,
      deductions: 120.2,
    });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getAllByText('₪4,679.80').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByRole('link', { name: 'All payslips' }).getAttribute('href')).toBe(
      '/payroll/payslips',
    );
  });

  it('checks the amounts before saving', async () => {
    renderPage('HR Admin', { 'GET /api/payroll/41': () => json(PAYSLIP) });
    fireEvent.click(await screen.findByRole('button', { name: 'Edit' }));
    const dialog = screen.getByRole('dialog');

    fireEvent.change(within(dialog).getByLabelText('Total deductions'), {
      target: { value: '1.555' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));

    within(dialog).getByText('Enter a non-negative amount with up to two decimals.');
    expect(callsTo('PATCH', '/api/payroll/41')).toHaveLength(0);
  });

  it('shows the server error inside the dialog and closes it with Cancel', async () => {
    renderPage('HR Admin', {
      'GET /api/payroll/41': () => json(PAYSLIP),
      'PATCH /api/payroll/41': () =>
        json(
          {
            statusCode: 400,
            message: 'The deductions must not be greater than the basic salary plus the bonuses',
          },
          400,
        ),
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Edit' }));
    const dialog = screen.getByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));

    await within(dialog).findByText(
      'The deductions must not be greater than the basic salary plus the bonuses',
    );
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('closes the edit dialog with Escape without saving', async () => {
    renderPage('HR Admin', { 'GET /api/payroll/41': () => json(PAYSLIP) });
    fireEvent.click(await screen.findByRole('button', { name: 'Edit' }));

    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(callsTo('PATCH', '/api/payroll/41')).toHaveLength(0);
  });

  it('marks the payslip as paid after a confirmation and locks it', async () => {
    renderPage('HR Admin', {
      'GET /api/payroll/41': () => json(PAYSLIP),
      'PATCH /api/payroll/41/pay': () => json(PAID),
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Mark as paid' }));

    const dialog = screen.getByRole('dialog', { name: 'Mark this payslip as paid?' });
    within(dialog).getByText(
      'Sara Ahmad is notified, and the payslip for November 2026 can no longer be changed.',
    );
    fireEvent.click(within(dialog).getByRole('button', { name: 'Mark as paid' }));

    within(await screen.findByRole('status')).getByText(
      'Payslip marked as paid. The employee was notified.',
    );
    within(hero()).getByText('Paid');
    screen.getByText('November 30, 2026');
    expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Mark as paid' })).toBeNull();
  });

  it('reads the payslip again when it was already paid elsewhere', async () => {
    const reads = [() => json(PAYSLIP), () => json(PAID)];
    renderPage('HR Admin', {
      'GET /api/payroll/41': () => reads.shift()!(),
      'PATCH /api/payroll/41/pay': () =>
        json({ statusCode: 409, message: 'The payslip is already paid' }, 409),
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Mark as paid' }));
    fireEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Mark as paid' }),
    );

    await within(screen.getByRole('dialog')).findByText('The payslip is already paid');
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' }));
    within(hero()).getByText('Paid');
    expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull();
  });

  it('keeps the payslip when reading it again fails after an error', async () => {
    const reads = [() => json(PAYSLIP), () => json({ statusCode: 500, message: 'down' }, 500)];
    renderPage('HR Admin', {
      'GET /api/payroll/41': () => reads.shift()!(),
      'PATCH /api/payroll/41/pay': () =>
        json({ statusCode: 409, message: 'The payslip is already paid' }, 409),
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Mark as paid' }));
    fireEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Mark as paid' }),
    );

    await within(screen.getByRole('dialog')).findByText('The payslip is already paid');
    within(hero()).getByText('Unpaid');
  });

  it('shows a paid payslip without actions', async () => {
    renderPage('HR Admin', { 'GET /api/payroll/42': () => json(OMAR_SLIP) }, '42');

    await screen.findByRole('heading', { level: 1, name: 'Omar Khalil' });
    screen.getByText('November 30, 2026');
    expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull();
  });

  it('shows not found for an unknown or hidden payslip', async () => {
    renderPage('Employee', {
      'GET /api/payroll/41': () => json({ statusCode: 404, message: 'Payslip not found' }, 404),
    });

    await screen.findByRole('heading', { name: 'Payslip not found' });
    screen.getByText('It does not exist, or you cannot view this payslip.');
    expect(screen.getByRole('link', { name: 'My payslips' }).getAttribute('href')).toBe(
      '/payroll/me',
    );
  });

  it('shows not found for an id that is not a number without a call', () => {
    renderPage('HR Admin', {}, 'abc');

    screen.getByRole('heading', { name: 'Payslip not found' });
    expect(screen.getByRole('link', { name: 'All payslips' }).getAttribute('href')).toBe(
      '/payroll/payslips',
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('shows an error with a retry', async () => {
    const reads = [
      () => json({ statusCode: 500, message: 'Internal server error' }, 500),
      () => json(PAYSLIP),
    ];
    renderPage('Employee', { 'GET /api/payroll/41': () => reads.shift()!() });

    const alert = await screen.findByRole('alert');
    within(alert).getByText('Could not load the payslip');
    fireEvent.click(within(alert).getByRole('button', { name: 'Try again' }));

    await screen.findByRole('heading', { level: 1, name: 'Sara Ahmad' });
  });
});
