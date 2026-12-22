import { fireEvent, render, screen } from '@testing-library/react';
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

// The body the form sends when nothing was changed.
const EMPLOYEE_FORM_BODY = {
  firstName: 'Sara',
  lastName: 'Ahmad',
  email: 'sara@company.com',
  role: 'Employee',
  position: 'Accountant',
  hireDate: '2026-01-15',
};

const PREFILLED: Record<string, string> = {
  'First name': 'Sara',
  'Last name': 'Ahmad',
  Email: 'sara@company.com',
  Role: 'Employee',
  Position: 'Accountant',
  'Hire date': '2026-01-15',
};

type Reply = () => Response | Promise<Response>;

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

const fetchMock = vi.fn<typeof fetch>();
let replies: Record<string, Reply>;

function renderPage(path = '/employees/12/edit', role = 'HR Admin') {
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

const input = (label: string) => screen.getByLabelText<HTMLInputElement>(label);

function change(label: string, value: string) {
  fireEvent.change(input(label), { target: { value } });
}

function submit() {
  fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
}

function patchCalls() {
  return fetchMock.mock.calls.filter(([, init]) => init?.method === 'PATCH');
}

describe('EditEmployeePage', () => {
  beforeEach(() => {
    replies = { 'GET /api/employees/12': () => json(EMPLOYEE) };
    fetchMock.mockReset();
    fetchMock.mockImplementation(async (url, init) =>
      replies[`${init?.method ?? 'GET'} ${url}`](),
    );
    vi.stubGlobal('fetch', fetchMock);
  });

  it('shows a loading state, then the form prefilled with the employee', async () => {
    renderPage();

    screen.getByRole('status');
    await screen.findByLabelText('First name');
    for (const [label, value] of Object.entries(PREFILLED)) {
      expect(input(label).value).toBe(value);
    }
    // Password, department and manager are not edited here.
    expect(screen.queryByLabelText('Password')).toBeNull();
    expect(screen.queryByLabelText('Department')).toBeNull();
    expect(screen.queryByLabelText('Manager')).toBeNull();
    expect(
      screen.getByRole('link', { name: 'Back to employees' }).getAttribute('href'),
    ).toBe('/employees');
  });

  it('shows the error state when the employee does not exist', async () => {
    replies = { 'GET /api/employees/99': () => json({ message: 'Employee not found' }, 404) };
    renderPage('/employees/99/edit');

    await screen.findByText('Could not open this employee');
    screen.getByText('Employee not found');
    expect(screen.queryByLabelText('First name')).toBeNull();
    screen.getByRole('link', { name: 'Back to employees' });
  });

  it.each([
    ['First name', '   ', 'First name is required.'],
    ['Last name', 'a'.repeat(51), 'Last name must be at most 50 characters.'],
    ['Email', '', 'Email is required.'],
    ['Email', 'not-an-email', 'Enter a valid email address.'],
    ['Role', '', 'Role is required.'],
    ['Position', '', 'Position is required.'],
    ['Hire date', '', 'Enter a valid hire date.'],
  ])('rejects %s "%s"', async (label, value, message) => {
    renderPage();
    await screen.findByLabelText('First name');
    change(label, value);
    submit();

    screen.getByText(message);
    expect(input(label).getAttribute('aria-invalid')).toBe('true');
    expect(patchCalls()).toHaveLength(0);
  });

  it('shows the server error on 409 and keeps the values', async () => {
    const message = 'An employee with this email already exists';
    replies['PATCH /api/employees/12'] = () => json({ message }, 409);
    renderPage();
    await screen.findByLabelText('First name');
    change('Email', 'employee@company.com');
    submit();

    expect((await screen.findByRole('alert')).textContent).toBe(message);
    expect(input('Email').value).toBe('employee@company.com');
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Save changes' }).disabled).toBe(
      false,
    );
  });

  it('shows the server error when the HR Admin changes their own role', async () => {
    const message = 'You cannot change your own role';
    replies = {
      'GET /api/employees/1': () =>
        json({ ...EMPLOYEE, userId: 1, firstName: 'System', role: 'HR Admin' }),
      'PATCH /api/employees/1': () => json({ message }, 400),
    };
    renderPage('/employees/1/edit');
    await screen.findByLabelText('First name');
    screen.getByText('You cannot change your own role.');
    change('Role', 'Employee');
    submit();

    expect((await screen.findByRole('alert')).textContent).toBe(message);
  });

  it('shows a loading state, then the success message with the saved values', async () => {
    let respond!: (response: Response) => void;
    replies['PATCH /api/employees/12'] = () =>
      new Promise((resolve) => {
        respond = resolve;
      });
    renderPage();
    await screen.findByLabelText('First name');
    change('First name', 'Sarah');
    change('Position', 'Senior Accountant');
    submit();

    const button = screen.getByRole<HTMLButtonElement>('button', { name: 'Saving changes...' });
    expect(button.disabled).toBe(true);
    expect(JSON.parse(String(patchCalls()[0][1]?.body))).toEqual({
      ...EMPLOYEE_FORM_BODY,
      firstName: 'Sarah',
      position: 'Senior Accountant',
    });

    respond(json({ ...EMPLOYEE, firstName: 'Sarah', position: 'Senior Accountant' }));

    expect((await screen.findByRole('status')).textContent).toBe(
      'Employee Sarah Ahmad was updated.',
    );
    expect(input('First name').value).toBe('Sarah');
    expect(input('Position').value).toBe('Senior Accountant');
  });

  it.each(['Manager', 'Employee'])('is not open to %s', (role) => {
    renderPage('/employees/12/edit', role);

    screen.getByText('You do not have permission to view this page.');
    // Only the top bar reads data: the unread notification count.
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual(['/api/notifications/unread-count']);
  });
});
