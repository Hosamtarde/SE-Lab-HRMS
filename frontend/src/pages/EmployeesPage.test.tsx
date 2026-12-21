import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';

const EMPLOYEES = [
  {
    userId: 12,
    firstName: 'Sara',
    lastName: 'Ahmad',
    email: 'sara@company.com',
    role: 'Employee',
    status: true,
    position: 'Accountant',
    hireDate: '2026-01-15',
    departmentName: 'Finance',
    managerName: 'Team Manager',
  },
  {
    userId: 2,
    firstName: 'Team',
    lastName: 'Manager',
    email: 'manager@company.com',
    role: 'Manager',
    status: false,
    position: 'IT Manager',
    hireDate: '2024-02-01',
    departmentName: 'Information Technology',
    managerName: 'System Admin',
  },
];

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

const fetchMock = vi.fn<typeof fetch>();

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
    <MemoryRouter initialEntries={['/employees']}>
      <App />
    </MemoryRouter>,
  );
}

describe('EmployeesPage', () => {
  beforeEach(() => {
    fetchMock.mockReset();
    fetchMock.mockImplementation(async () => json(EMPLOYEES));
    vi.stubGlobal('fetch', fetchMock);
  });

  it('shows a loading state, then a row with an Edit link per employee', async () => {
    renderPage();

    screen.getByRole('status');
    const table = await screen.findByRole('table');
    expect(screen.queryByRole('status')).toBeNull();
    expect(fetchMock.mock.calls[0][0]).toBe('/api/employees');

    const rows = within(table).getAllByRole('row').slice(1);
    expect(rows).toHaveLength(2);
    const cells = within(rows[0])
      .getAllByRole('cell')
      .map((cell) => cell.textContent);
    expect(within(rows[0]).getByRole('rowheader').textContent).toBe('Sara Ahmad');
    expect(cells).toEqual([
      'sara@company.com',
      'Employee',
      'Accountant',
      'Finance',
      'Team Manager',
      'Active',
      'Edit',
    ]);
    within(rows[1]).getByText('Inactive');

    expect(
      screen.getByRole('link', { name: 'Edit Sara Ahmad' }).getAttribute('href'),
    ).toBe('/employees/12/edit');
    expect(
      screen.getByRole('link', { name: 'Edit Team Manager' }).getAttribute('href'),
    ).toBe('/employees/2/edit');
    screen.getByText('2 employees');
  });

  it('links to the Add employee page from the header', async () => {
    renderPage();
    await screen.findByRole('table');

    fireEvent.click(screen.getByRole('link', { name: 'Add employee' }));

    await screen.findByRole('heading', { name: 'Add employee', level: 1 });
  });

  it('opens the edit page from the Edit link', async () => {
    renderPage();
    await screen.findByRole('table');

    fireEvent.click(screen.getByRole('link', { name: 'Edit Sara Ahmad' }));

    await screen.findByRole('heading', { name: 'Edit employee', level: 1 });
  });

  it('shows the empty state when there are no employees', async () => {
    fetchMock.mockImplementation(async () => json([]));
    renderPage();

    await screen.findByRole('heading', { name: 'No employees yet' });
    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.getAllByRole('link', { name: 'Add employee' })).toHaveLength(2);
  });

  it('shows the error state and loads again on retry', async () => {
    fetchMock.mockImplementationOnce(async () => json({ message: 'Server down' }, 500));
    renderPage();

    const alert = await screen.findByRole('alert');
    within(alert).getByText('Could not load employees');
    within(alert).getByText('Server down');

    fireEvent.click(within(alert).getByRole('button', { name: 'Try again' }));

    await screen.findByRole('table');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it.each(['Manager', 'Employee'])('is not open to %s', (role) => {
    renderPage(role);

    screen.getByText('You do not have permission to view this page.');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
