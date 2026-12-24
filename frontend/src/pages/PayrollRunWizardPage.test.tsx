import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { EmployeeListItem } from '../api/employees';
import {
  bodyOf,
  callsTo,
  json,
  mockApi,
  never,
  OMAR_SLIP,
  PAYSLIP,
  renderRoute,
  type Reply,
} from '../test/payroll';
import { PayrollRunWizardPage } from './PayrollRunWizardPage';

const person = (userId: number, firstName: string, status = true): EmployeeListItem => ({
  userId,
  firstName,
  lastName: 'Test',
  email: `${firstName.toLowerCase()}@company.com`,
  role: 'Employee',
  status,
  position: 'Developer',
  hireDate: '2026-01-15',
  departmentName: 'Sales',
  managerName: 'Team Manager',
});

const EMPLOYEES = [
  person(7, 'Omar'),
  person(3, 'Sara'),
  person(9, 'Rami', false),
  person(5, 'Lina'),
];

function renderPage(replies: Record<string, Reply> = {}) {
  mockApi({
    'GET /api/employees': () => json(EMPLOYEES),
    'GET /api/payroll?month=2026-12': () => json([]),
    'POST /api/payroll': () => json(PAYSLIP, 201),
    ...replies,
  });
  renderRoute('HR Admin', '/payroll/run', { '/payroll/run': <PayrollRunWizardPage /> });
}

const next = () => screen.getByRole('button', { name: 'Next' });
const amount = (label: string, name: string) => screen.getByLabelText(`${label} for ${name} Test`);
const type = (element: HTMLElement, value: string) =>
  fireEvent.change(element, { target: { value } });

async function toReview(bonus = '') {
  await screen.findByRole('heading', { name: 'Payroll month' });
  if (bonus) {
    type(screen.getByLabelText('Bonuses (per payslip)'), bonus);
  }
  fireEvent.click(next());
  await screen.findByRole('heading', { name: 'Review the amounts and add bonuses where needed.' });
}

describe('PayrollRunWizardPage', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 24, 9, 0));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows a loading state, then the month step for the current month', async () => {
    renderPage({ 'GET /api/employees': never });
    screen.getByText('Loading...');
  });

  it('starts at the current month with three numbered steps', async () => {
    renderPage();

    await screen.findByRole('heading', { name: 'Payroll month' });
    expect((screen.getByLabelText('Payroll month') as HTMLInputElement).value).toBe('2026-12');
    const steps = within(screen.getByRole('list', { name: 'Run payroll' })).getAllByRole(
      'listitem',
    );
    expect(steps.map((step) => step.textContent)).toEqual(['1Month', '2Review', '3Confirm']);
    expect(steps[0].getAttribute('aria-current')).toBe('step');
    screen.getByText(/One payslip per employee per month/);
  });

  it('blocks Next for an invalid bonus or month', async () => {
    renderPage();
    await screen.findByRole('heading', { name: 'Payroll month' });

    type(screen.getByLabelText('Bonuses (per payslip)'), '10.555');
    screen.getByText('Enter a non-negative amount with up to two decimals.');
    expect((next() as HTMLButtonElement).disabled).toBe(true);

    type(screen.getByLabelText('Bonuses (per payslip)'), '');
    type(screen.getByLabelText('Payroll month'), '');
    screen.getByText('Choose a month.');
    expect((next() as HTMLButtonElement).disabled).toBe(true);
  });

  it('issues a payslip to every active employee with the typed amounts', async () => {
    renderPage();
    await toReview('100');

    const table = screen.getByRole('table', { name: 'Payslips for December 2026' });
    expect(
      within(table)
        .getAllByRole('rowheader')
        .map((cell) => cell.textContent),
    ).toEqual(['LTLina TestDeveloper', 'OTOmar TestDeveloper', 'STSara TestDeveloper']);
    expect((amount('Bonus', 'Omar') as HTMLInputElement).value).toBe('100');
    expect((next() as HTMLButtonElement).disabled).toBe(true);
    screen.getByText(/Enter a basic salary for every employee/);

    type(amount('Basic salary', 'Lina'), '3000');
    type(amount('Basic salary', 'Omar'), '0.1');
    type(amount('Bonus', 'Omar'), '0.2');
    type(amount('Basic salary', 'Sara'), '4500');
    type(amount('Deductions', 'Sara'), '120.5');
    within(table).getByText('₪0.30');
    within(table).getByText('₪4,479.50');
    fireEvent.click(next());

    const confirm = screen
      .getByRole('heading', { name: 'Confirm and issue payslips' })
      .closest('section')!;
    within(confirm).getByText(
      '3 payslips will be created and each employee notified. The same month cannot be run twice.',
    );
    within(confirm).getByText('₪200.20');
    within(confirm).getByText('₪7,579.80');
    fireEvent.click(within(confirm).getByRole('button', { name: 'Confirm and issue payslips' }));

    await screen.findByText(
      'At /payroll/runs/2026-12 with Payroll for December 2026 was issued to 3 employees.',
    );
    expect(callsTo('POST', '/api/payroll')).toHaveLength(3);
    expect(bodyOf('POST', '/api/payroll', 1)).toEqual({
      userId: 7,
      salaryMonth: '2026-12',
      basicSalary: 0.1,
      bonuses: 0.2,
      deductions: 0,
    });
    expect(callsTo('GET', '/api/payroll?month=2026-12')).toHaveLength(1);
  });

  it('skips the employees who already have a payslip and goes back and forth', async () => {
    renderPage({ 'GET /api/payroll?month=2026-12': () => json([{ ...PAYSLIP, userId: 3 }]) });
    await toReview();

    screen.getByText('Will be skipped');
    screen.getByText('1 employee already has a payslip for this month and will be skipped.');
    expect(screen.queryByLabelText('Basic salary for Sara Test')).toBeNull();
    type(amount('Basic salary', 'Lina'), '1000');
    type(amount('Basic salary', 'Omar'), '1000');
    type(amount('Deductions', 'Omar'), '1000.01');
    screen.getByText(/The deductions must not be greater than the basic salary plus the bonuses/);
    expect((next() as HTMLButtonElement).disabled).toBe(true);
    type(amount('Deductions', 'Omar'), '');

    fireEvent.click(next());
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect((amount('Basic salary', 'Omar') as HTMLInputElement).value).toBe('1000');
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    await screen.findByRole('heading', { name: 'Payroll month' });

    fireEvent.click(next());
    await screen.findByRole('table');
    expect((amount('Basic salary', 'Omar') as HTMLInputElement).value).toBe('1000');
  });

  it('names two skipped employees in the plural', async () => {
    renderPage({
      'GET /api/payroll?month=2026-12': () => json([{ ...PAYSLIP, userId: 3 }, OMAR_SLIP]),
    });
    await toReview();

    screen.getByText('2 employees already have a payslip for this month and will be skipped.');
    type(amount('Basic salary', 'Lina'), '1000');
    fireEvent.click(next());
    screen.getByText(
      '1 payslip will be created and each employee notified. The same month cannot be run twice.',
    );
  });

  it('cannot run a payroll without active employees', async () => {
    renderPage({ 'GET /api/employees': () => json([person(9, 'Rami', false)]) });

    await screen.findByRole('heading', { name: 'Payroll month' });
    expect((next() as HTMLButtonElement).disabled).toBe(true);
    type(screen.getByLabelText('Scope'), 'one');
    expect(within(screen.getByLabelText('Employee')).queryAllByRole('option')).toHaveLength(0);
  });

  it('counts a payslip issued meanwhile as skipped', async () => {
    const answers = [
      () => json(PAYSLIP, 201),
      () =>
        json(
          { statusCode: 409, message: 'The employee already has a payslip for this month' },
          409,
        ),
      () => json({ statusCode: 400, message: 'basicSalary must not be negative' }, 400),
    ];
    renderPage({ 'POST /api/payroll': () => answers.shift()!() });
    await toReview();
    for (const name of ['Lina', 'Omar', 'Sara']) {
      type(amount('Basic salary', name), '1000');
    }
    fireEvent.click(next());
    fireEvent.click(screen.getByRole('button', { name: 'Confirm and issue payslips' }));

    await screen.findByText(
      'At /payroll/runs/2026-12 with Payroll for December 2026 was issued to 1 employee. 2 skipped.',
    );
  });

  it('stays on the confirm step when no payslip could be issued', async () => {
    renderPage({
      'POST /api/payroll': () =>
        json({ statusCode: 400, message: 'basicSalary must not be negative' }, 400),
    });
    await screen.findByRole('heading', { name: 'Payroll month' });
    type(screen.getByLabelText('Scope'), 'one');
    type(screen.getByLabelText('Employee'), '7');
    fireEvent.click(next());
    await screen.findByRole('table');
    type(amount('Basic salary', 'Omar'), '1000');
    fireEvent.click(next());
    fireEvent.click(screen.getByRole('button', { name: 'Confirm and issue payslips' }));

    within(await screen.findByRole('alert')).getByText(
      'Omar Test: basicSalary must not be negative',
    );
    screen.getByRole('heading', { name: 'Confirm and issue payslips' });
  });

  it('reports that every payslip already exists', async () => {
    renderPage({
      'POST /api/payroll': () =>
        json(
          { statusCode: 409, message: 'The employee already has a payslip for this month' },
          409,
        ),
    });
    await toReview();
    for (const name of ['Lina', 'Omar', 'Sara']) {
      type(amount('Basic salary', name), '1000');
    }
    fireEvent.click(next());
    fireEvent.click(screen.getByRole('button', { name: 'Confirm and issue payslips' }));

    within(await screen.findByRole('alert')).getByText(
      'Every employee already has a payslip for this month.',
    );
  });

  it('blocks one employee who already has a payslip', async () => {
    renderPage({ 'GET /api/payroll?month=2026-12': () => json([OMAR_SLIP]) });
    await screen.findByRole('heading', { name: 'Payroll month' });
    type(screen.getByLabelText('Scope'), 'one');
    type(screen.getByLabelText('Employee'), '7');
    fireEvent.click(next());

    await screen.findByText('This employee already has a payslip for this month.');
    expect((next() as HTMLButtonElement).disabled).toBe(true);
  });

  it('shows the error when the month cannot be checked', async () => {
    renderPage({
      'GET /api/payroll?month=2026-12': () =>
        json({ statusCode: 500, message: 'Internal server error' }, 500),
    });
    await screen.findByRole('heading', { name: 'Payroll month' });
    fireEvent.click(next());

    within(await screen.findByRole('alert')).getByText('Internal server error');
    screen.getByRole('heading', { name: 'Payroll month' });
  });

  it('shows an error with a retry when the employees cannot be loaded', async () => {
    const answers = [
      () => json({ statusCode: 500, message: 'Internal server error' }, 500),
      () => json(EMPLOYEES),
    ];
    renderPage({ 'GET /api/employees': () => answers.shift()!() });

    const alert = await screen.findByRole('alert');
    within(alert).getByText('Could not load the employees');
    fireEvent.click(within(alert).getByRole('button', { name: 'Try again' }));

    await waitFor(() => screen.getByRole('heading', { name: 'Payroll month' }));
  });
});
