import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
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
      'EditDepartment and managerDeactivate',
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

  it('shows a Department and manager link on every row, active or not', async () => {
    renderPage();
    await screen.findByRole('table');

    expect(
      screen
        .getByRole('link', { name: 'Department and manager Sara Ahmad' })
        .getAttribute('href'),
    ).toBe('/employees/12/assignment');
    expect(
      screen
        .getByRole('link', { name: 'Department and manager Team Manager' })
        .getAttribute('href'),
    ).toBe('/employees/2/assignment');
  });

  it('opens the assignment page from the Department and manager link', async () => {
    renderPage();
    await screen.findByRole('table');

    fireEvent.click(screen.getByRole('link', { name: 'Department and manager Sara Ahmad' }));

    await screen.findByRole('heading', { name: 'Department and manager', level: 1 });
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
    expect(fetchMock.mock.calls.filter(([url]) => url === '/api/employees')).toHaveLength(2);
  });

  it.each(['Manager', 'Employee'])('is not open to %s', (role) => {
    renderPage(role);

    screen.getByText('You do not have permission to view this page.');
    // Only the top bar reads data: the unread notification count.
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual(['/api/notifications/unread-count']);
  });

  describe('deactivate', () => {
    // Sara is active, Team Manager is inactive, System Admin is the signed-in user.
    const OWN_ROW = {
      ...EMPLOYEES[0],
      userId: 1,
      firstName: 'System',
      lastName: 'Admin',
      email: 'admin@company.com',
      role: 'HR Admin',
    };
    const LIST = [...EMPLOYEES, OWN_ROW];
    const DEACTIVATED = [{ ...EMPLOYEES[0], status: false }, EMPLOYEES[1], OWN_ROW];

    const deactivateCalls = () =>
      fetchMock.mock.calls.filter(([url]) => String(url).endsWith('/deactivate'));

    async function openDialog() {
      renderPage();
      await screen.findByRole('table');
      const action = screen.getByRole('button', { name: 'Deactivate Sara Ahmad' });
      action.focus();
      fireEvent.click(action);
      return screen.getByRole('dialog', { name: 'Deactivate employee' });
    }

    beforeEach(() => {
      fetchMock.mockImplementation(async () => json(LIST));
    });

    it('shows the action only for active employees other than the signed-in user', async () => {
      renderPage();
      await screen.findByRole('table');

      screen.getByRole('button', { name: 'Deactivate Sara Ahmad' });
      expect(screen.queryByRole('button', { name: 'Deactivate Team Manager' })).toBeNull();
      expect(screen.queryByRole('button', { name: 'Deactivate System Admin' })).toBeNull();
      // The other actions stay on those rows.
      screen.getByRole('link', { name: 'Edit Team Manager' });
      screen.getByRole('link', { name: 'Edit System Admin' });
    });

    it('opens a dialog with the name, and Cancel closes it without a request', async () => {
      const dialog = await openDialog();

      within(dialog).getByText('Sara Ahmad');
      expect(document.activeElement).toBe(within(dialog).getByRole('button', { name: 'Cancel' }));

      fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));

      expect(screen.queryByRole('dialog')).toBeNull();
      expect(deactivateCalls()).toHaveLength(0);
      expect(document.activeElement).toBe(
        screen.getByRole('button', { name: 'Deactivate Sara Ahmad' }),
      );
    });

    it('closes with Escape without a request', async () => {
      const dialog = await openDialog();

      fireEvent.keyDown(dialog, { key: 'Escape' });

      expect(screen.queryByRole('dialog')).toBeNull();
      expect(deactivateCalls()).toHaveLength(0);
    });

    it('sends the request, reloads the list and shows a success message', async () => {
      let finish: (response: Response) => void = () => {};
      fetchMock.mockImplementation(async (url) => {
        if (String(url).endsWith('/deactivate')) {
          return new Promise<Response>((resolve) => {
            finish = resolve;
          });
        }
        return json(deactivateCalls().length > 0 ? DEACTIVATED : LIST);
      });
      const dialog = await openDialog();

      fireEvent.click(within(dialog).getByRole('button', { name: 'Deactivate' }));

      // The confirm button shows the loading state while the request runs.
      const confirm = within(dialog).getByRole('button', { name: 'Deactivate' });
      expect(confirm.getAttribute('aria-busy')).toBe('true');
      expect((confirm as HTMLButtonElement).disabled).toBe(true);
      expect(deactivateCalls()).toEqual([
        ['/api/employees/12/deactivate', expect.objectContaining({ method: 'PATCH' })],
      ]);

      finish(json({ ...EMPLOYEES[0], status: false, departmentId: 3, managerId: 2 }));

      await screen.findByText('Employee Sara Ahmad was deactivated.');
      expect(screen.queryByRole('dialog')).toBeNull();
      // The old list stays on screen until the reload starts, so the first
      // table found can still be the old one. Waits for the reloaded row.
      await waitFor(() => {
        const saraRow = screen.getByRole('rowheader', { name: 'Sara Ahmad' }).closest('tr');
        within(saraRow as HTMLElement).getByText('Inactive');
      });
      const listCalls = fetchMock.mock.calls.filter(([url]) => url === '/api/employees');
      expect(listCalls).toHaveLength(2);
      expect(screen.queryByRole('button', { name: 'Deactivate Sara Ahmad' })).toBeNull();
      screen.getByText('Employee Sara Ahmad was deactivated.');
    });

    it('shows the server error inside the dialog and keeps it open', async () => {
      fetchMock.mockImplementation(async (url) =>
        String(url).endsWith('/deactivate')
          ? json({ message: 'Employee is already deactivated' }, 409)
          : json(LIST),
      );
      const dialog = await openDialog();

      fireEvent.click(within(dialog).getByRole('button', { name: 'Deactivate' }));

      const alert = await within(dialog).findByRole('alert');
      within(alert).getByText('Employee is already deactivated');
      screen.getByRole('dialog', { name: 'Deactivate employee' });
      expect(screen.queryByText(/was deactivated/)).toBeNull();
      expect((within(dialog).getByRole('button', { name: 'Deactivate' }) as HTMLButtonElement).disabled).toBe(false);
    });
  });
});
