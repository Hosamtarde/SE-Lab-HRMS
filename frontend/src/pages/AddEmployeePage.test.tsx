import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';

const DEPARTMENTS = [
  { departmentId: 3, departmentName: 'Finance' },
  { departmentId: 4, departmentName: 'Sales' },
];
const MANAGERS = [{ userId: 2, firstName: 'Team', lastName: 'Manager', role: 'Manager' }];

const VALID_VALUES: Record<string, string> = {
  'First name': 'Sara',
  'Last name': 'Ahmad',
  Email: 'sara@company.com',
  Password: 'Secret@123',
  Role: 'Employee',
  Position: 'Accountant',
  'Hire date': '2026-01-15',
  Department: '3',
  Manager: '2',
};

type Reply = () => Response | Promise<Response>;

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

const fetchMock = vi.fn<typeof fetch>();
let replies: Record<string, Reply>;

function renderPage(role = 'HR Admin') {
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
    <MemoryRouter initialEntries={['/employees/new']}>
      <App />
    </MemoryRouter>,
  );
}

function fill(changes: Record<string, string> = {}) {
  for (const [label, value] of Object.entries({ ...VALID_VALUES, ...changes })) {
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  }
}

function submit() {
  fireEvent.click(screen.getByRole('button', { name: 'Add employee' }));
}

async function renderLoadedPage() {
  renderPage();
  await screen.findByRole('option', { name: 'Finance' });
  await screen.findByRole('option', { name: 'Team Manager (Manager)' });
}

function postCalls() {
  return fetchMock.mock.calls.filter(([, init]) => init?.method === 'POST');
}

describe('AddEmployeePage', () => {
  beforeEach(() => {
    replies = {
      'GET /api/departments': () => json(DEPARTMENTS),
      'GET /api/employees/managers': () => json(MANAGERS),
    };
    fetchMock.mockReset();
    fetchMock.mockImplementation(async (url, init) => replies[`${init?.method} ${url}`]());
    vi.stubGlobal('fetch', fetchMock);
  });

  it('shows a loading state, then the departments and managers', async () => {
    renderPage();

    expect(screen.getAllByRole('status')).toHaveLength(2);
    expect(screen.getByLabelText<HTMLSelectElement>('Department').disabled).toBe(true);
    expect(screen.getByLabelText<HTMLSelectElement>('Manager').disabled).toBe(true);

    await screen.findByRole('option', { name: 'Sales' });
    await screen.findByRole('option', { name: 'Team Manager (Manager)' });
    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.getByLabelText<HTMLSelectElement>('Department').disabled).toBe(false);
    expect(screen.getByLabelText<HTMLSelectElement>('Manager').disabled).toBe(false);
  });

  it('shows an error when the lists cannot be loaded', async () => {
    replies['GET /api/departments'] = () => json({ message: 'Server down' }, 500);
    replies['GET /api/employees/managers'] = () => json({ message: 'Server down' }, 500);
    renderPage();

    await screen.findByText('Could not load departments: Server down');
    await screen.findByText('Could not load managers: Server down');
    expect(screen.getByLabelText<HTMLSelectElement>('Department').disabled).toBe(true);
  });

  it('shows validation errors for an empty form', async () => {
    await renderLoadedPage();
    submit();

    screen.getByText('First name is required.');
    screen.getByText('Last name is required.');
    screen.getByText('Email is required.');
    screen.getByText('Password must be at least 8 characters.');
    screen.getByText('Role is required.');
    screen.getByText('Position is required.');
    screen.getByText('Enter a valid hire date.');
    screen.getByText('Department is required.');
    screen.getByText('Manager is required.');
    expect(postCalls()).toHaveLength(0);
  });

  it.each([
    ['First name', '   ', 'First name is required.'],
    ['Last name', 'a'.repeat(51), 'Last name must be at most 50 characters.'],
    ['Position', 'a'.repeat(51), 'Position must be at most 50 characters.'],
    ['Email', 'not-an-email', 'Enter a valid email address.'],
    ['Email', `${'a'.repeat(100)}@company.com`, 'Email must be at most 100 characters.'],
    ['Password', 'short12', 'Password must be at least 8 characters.'],
  ])('rejects %s "%s"', async (label, value, message) => {
    await renderLoadedPage();
    fill({ [label]: value });
    submit();

    screen.getByText(message);
    expect(postCalls()).toHaveLength(0);
  });

  it('shows the server error on 409 and keeps the form', async () => {
    const message = 'An employee with this email already exists';
    replies['POST /api/employees'] = () => json({ message }, 409);
    await renderLoadedPage();
    fill();
    submit();

    expect((await screen.findByRole('alert')).textContent).toBe(message);
    expect(screen.getByLabelText<HTMLInputElement>('Email').value).toBe('sara@company.com');
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Add employee' }).disabled).toBe(
      false,
    );
  });

  it('shows a loading state, then the success message, and clears the form', async () => {
    let respond!: (response: Response) => void;
    replies['POST /api/employees'] = () =>
      new Promise((resolve) => {
        respond = resolve;
      });
    await renderLoadedPage();
    fill();
    submit();

    const button = screen.getByRole<HTMLButtonElement>('button', { name: 'Adding employee...' });
    expect(button.disabled).toBe(true);
    expect(JSON.parse(String(postCalls()[0][1]?.body))).toEqual({
      firstName: 'Sara',
      lastName: 'Ahmad',
      email: 'sara@company.com',
      password: 'Secret@123',
      role: 'Employee',
      position: 'Accountant',
      hireDate: '2026-01-15',
      departmentId: 3,
      managerId: 2,
    });

    respond(json({ userId: 12, firstName: 'Sara', lastName: 'Ahmad' }, 201));

    await screen.findByText('Employee Sara Ahmad was created.');
    for (const label of Object.keys(VALID_VALUES)) {
      expect(screen.getByLabelText<HTMLInputElement>(label).value).toBe('');
    }
  });

  it('reloads the managers after a new manager was created', async () => {
    replies['POST /api/employees'] = () =>
      json({ userId: 12, firstName: 'Sara', lastName: 'Ahmad' }, 201);
    await renderLoadedPage();
    fill({ Role: 'Manager' });
    submit();

    await waitFor(() => {
      const loads = fetchMock.mock.calls.filter(([url]) => url === '/api/employees/managers');
      expect(loads).toHaveLength(2);
    });
    await screen.findByRole('option', { name: 'Team Manager (Manager)' });
  });

  it.each(['Manager', 'Employee'])('is not open to %s', (role) => {
    renderPage(role);

    screen.getByText('You do not have permission to view this page.');
    // Only the top bar reads data: the unread notification count.
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual(['/api/notifications/unread-count']);
  });
});
