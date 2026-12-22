import { fireEvent, render, screen, within, type waitForOptions } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';

const EMPLOYEE = {
  userId: 12,
  firstName: 'Sara',
  lastName: 'Ahmad',
  email: 'sara@company.com',
  role: 'Employee',
  status: true,
  position: 'Accountant',
  hireDate: '2026-01-15',
  departmentId: 3,
  departmentName: 'Finance',
  managerId: 2,
  managerName: 'Team Manager',
};

const ADMIN = {
  ...EMPLOYEE,
  userId: 1,
  firstName: 'System',
  lastName: 'Admin',
  role: 'HR Admin',
  departmentId: 1,
  departmentName: 'Human Resources',
  managerId: 1,
  managerName: 'System Admin',
};

const DEPARTMENTS = [
  { departmentId: 3, departmentName: 'Finance' },
  { departmentId: 1, departmentName: 'Human Resources' },
  { departmentId: 4, departmentName: 'Sales' },
];

const MANAGERS = [
  { userId: 7, firstName: 'Omar', lastName: 'Khalil', role: 'Manager' },
  { userId: 1, firstName: 'System', lastName: 'Admin', role: 'HR Admin' },
  { userId: 2, firstName: 'Team', lastName: 'Manager', role: 'Manager' },
  { userId: 12, firstName: 'Sara', lastName: 'Ahmad', role: 'Manager' },
];

type Reply = () => Response | Promise<Response>;

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

const fetchMock = vi.fn<typeof fetch>();
let replies: Record<string, Reply>;

function renderPage(path = '/employees/12/assignment', role = 'HR Admin') {
  localStorage.setItem('token', 'abc123');
  localStorage.setItem(
    'user',
    JSON.stringify({
      userId: 1,
      firstName: 'System',
      lastName: 'Admin',
      email: 'admin@company.com',
      role,
    }),
  );
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
}

// Never answers, so a request stays loading.
const pending: Reply = () => new Promise<Response>(() => {});

const select = (label: string) => screen.getByLabelText<HTMLSelectElement>(label);

const optionLabels = (label: string) =>
  Array.from(select(label).options).map((option) => option.textContent);

function change(label: string, value: string) {
  fireEvent.change(select(label), { target: { value } });
}

function submit() {
  fireEvent.click(screen.getByRole('button', { name: 'Save' }));
}

function patchCalls() {
  return fetchMock.mock.calls.filter(([, init]) => init?.method === 'PATCH');
}

// The first test of this file also pays for the first render of the app in a
// new test worker. With the whole suite running in parallel that can take
// longer than the default 1000 ms of findBy, although the page is correct.
const FIRST_RENDER_TIMEOUT = 4000;

// Ready when both lists are loaded.
async function waitForLists(options?: waitForOptions) {
  await screen.findByRole('option', { name: 'Sales' }, options);
  await screen.findByRole('option', { name: 'Omar Khalil (Manager)' }, options);
}

async function openForm(path?: string) {
  renderPage(path);
  await waitForLists();
}

describe('EmployeeAssignmentPage', () => {
  beforeEach(() => {
    replies = {
      'GET /api/employees/12': () => json(EMPLOYEE),
      'GET /api/employees/1': () => json(ADMIN),
      'GET /api/departments': () => json(DEPARTMENTS),
      'GET /api/employees/managers': () => json(MANAGERS),
    };
    fetchMock.mockReset();
    fetchMock.mockImplementation(async (url, init) =>
      replies[`${init?.method ?? 'GET'} ${url}`](),
    );
    vi.stubGlobal('fetch', fetchMock);
  });

  it('shows a loading state, then the employee and the prefilled selects', async () => {
    renderPage();

    screen.getByRole('status');
    await waitForLists({ timeout: FIRST_RENDER_TIMEOUT });

    screen.getByRole('heading', { name: 'Department and manager', level: 1 });
    const details = screen.getByText('Name').closest('dl') as HTMLElement;
    within(details).getByText('Sara Ahmad');
    within(details).getByText('Employee');
    within(details).getByText('Finance');
    within(details).getByText('Team Manager');
    expect(select('Department').value).toBe('3');
    expect(select('Manager').value).toBe('2');
    expect(
      screen.getByRole('link', { name: 'Back to employees' }).getAttribute('href'),
    ).toBe('/employees');
  });

  it('shows a loading state for each list while it loads', async () => {
    replies['GET /api/departments'] = pending;
    replies['GET /api/employees/managers'] = pending;
    renderPage();
    await screen.findByLabelText('Department');

    expect(screen.getAllByRole('status')).toHaveLength(2);
    expect(select('Department').disabled).toBe(true);
    expect(select('Manager').disabled).toBe(true);
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Save' }).disabled).toBe(true);
  });

  it('shows an error when a list cannot be loaded', async () => {
    replies['GET /api/employees/managers'] = () => json({ message: 'Server down' }, 500);
    renderPage();

    expect((await screen.findByRole('alert')).textContent).toBe(
      'Could not load managers: Server down',
    );
    await screen.findByRole('option', { name: 'Sales' });
    expect(select('Manager').disabled).toBe(true);
  });

  it('hides the employee themself from the manager list', async () => {
    await openForm();

    expect(optionLabels('Manager')).toEqual([
      'Select a manager',
      'Omar Khalil (Manager)',
      'System Admin (HR Admin)',
      'Team Manager (Manager)',
    ]);
  });

  it('keeps the HR Admin in their own manager list', async () => {
    await openForm('/employees/1/assignment');

    expect(optionLabels('Manager')).toContain('System Admin (HR Admin)');
    expect(select('Manager').value).toBe('1');
    expect(select('Department').value).toBe('1');
  });

  it('asks for a new manager when the current one is not in the list', async () => {
    replies['GET /api/employees/12'] = () => json({ ...EMPLOYEE, managerId: 99 });
    await openForm();

    expect(select('Manager').value).toBe('');
    submit();

    screen.getByText('Manager is required.');
    expect(patchCalls()).toHaveLength(0);
  });

  it.each([
    ['Department', 'Department is required.'],
    ['Manager', 'Manager is required.'],
  ])('requires the %s', async (label, message) => {
    await openForm();
    change(label, '');
    submit();

    screen.getByText(message);
    expect(select(label).getAttribute('aria-invalid')).toBe('true');
    expect(patchCalls()).toHaveLength(0);
  });

  it('shows a loading state, then the success message with the new values', async () => {
    let respond!: (response: Response) => void;
    replies['PATCH /api/employees/12/assignment'] = () =>
      new Promise((resolve) => {
        respond = resolve;
      });
    await openForm();
    change('Department', '4');
    change('Manager', '7');
    submit();

    const button = screen.getByRole<HTMLButtonElement>('button', { name: 'Saving...' });
    expect(button.disabled).toBe(true);
    expect(select('Department').disabled).toBe(true);
    expect(JSON.parse(String(patchCalls()[0][1]?.body))).toEqual({
      departmentId: 4,
      managerId: 7,
    });

    respond(
      json({
        ...EMPLOYEE,
        departmentId: 4,
        departmentName: 'Sales',
        managerId: 7,
        managerName: 'Omar Khalil',
      }),
    );

    expect((await screen.findByRole('status')).textContent).toBe(
      'Sara Ahmad now works in Sales, managed by Omar Khalil.',
    );
    expect(select('Department').value).toBe('4');
    expect(select('Manager').value).toBe('7');
    const employeePanel = screen.getByText('Current department').closest('dl') as HTMLElement;
    within(employeePanel).getByText('Sales');
    within(employeePanel).getByText('Omar Khalil');
  });

  it('shows the server error and keeps the values', async () => {
    const message = 'The selected manager must be an active Manager or HR Admin';
    replies['PATCH /api/employees/12/assignment'] = () => json({ message }, 400);
    await openForm();
    change('Manager', '7');
    submit();

    expect((await screen.findByRole('alert')).textContent).toBe(message);
    expect(select('Manager').value).toBe('7');
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Save' }).disabled).toBe(false);
  });

  it('shows the error state when the employee does not exist', async () => {
    replies['GET /api/employees/99'] = () => json({ message: 'Employee not found' }, 404);
    renderPage('/employees/99/assignment');

    await screen.findByText('Could not open this employee');
    screen.getByText('Employee not found');
    expect(screen.queryByLabelText('Department')).toBeNull();
    screen.getByRole('link', { name: 'Back to employees' });
  });

  it.each(['Manager', 'Employee'])('is not open to %s', (role) => {
    renderPage('/employees/12/assignment', role);

    screen.getByText('You do not have permission to view this page.');
    // Only the top bar reads data: the unread notification count.
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual(['/api/notifications/unread-count']);
  });
});
