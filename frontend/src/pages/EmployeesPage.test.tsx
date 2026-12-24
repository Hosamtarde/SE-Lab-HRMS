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

function openMenu(name: string) {
  const trigger = screen.getByRole('button', { name: `Actions for ${name}` });
  fireEvent.click(trigger);
  return trigger;
}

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

  it('shows a loading state, then a row with a person cell, badges and a row menu', async () => {
    renderPage();

    screen.getByRole('status');
    const table = await screen.findByRole('table', { name: 'All employees' });
    expect(screen.queryByRole('status')).toBeNull();
    expect(fetchMock.mock.calls[0][0]).toBe('/api/employees');

    expect(
      within(table)
        .getAllByRole('columnheader')
        .map((cell) => cell.textContent),
    ).toEqual(['Employee', 'Department', 'Role', 'Position', 'Manager', 'Status', 'Actions']);
    const rows = within(table).getAllByRole('row').slice(1);
    expect(rows).toHaveLength(2);
    const cells = within(rows[0])
      .getAllByRole('cell')
      .map((cell) => cell.textContent);
    expect(within(rows[0]).getByRole('rowheader').textContent).toBe('SASara Ahmadsara@company.com');
    expect(cells).toEqual(['Finance', 'Employee', 'Accountant', 'Team Manager', 'Active', '']);
    within(rows[1]).getByText('Inactive');
    within(rows[0]).getByRole('button', { name: 'Actions for Sara Ahmad' });
    screen.getByText('2 employees');
  });

  it('links to the Add employee page from the header', async () => {
    renderPage();
    await screen.findByRole('table');

    fireEvent.click(screen.getByRole('link', { name: 'Add employee' }));

    await screen.findByRole('heading', { name: 'Add employee', level: 1 });
  });

  it('opens a row menu with the actions of the row, closed by Escape', async () => {
    renderPage();
    await screen.findByRole('table');
    const trigger = openMenu('Team Manager');

    const menu = screen.getByRole('menu', { name: 'Actions for Team Manager' });
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    expect(
      within(menu)
        .getAllByRole('menuitem')
        .map((item) => item.textContent),
    ).toEqual(['Edit', 'Department and manager']);
    expect(document.activeElement).toBe(within(menu).getByRole('menuitem', { name: 'Edit' }));

    fireEvent.keyDown(document, { key: 'Escape' });

    expect(screen.queryByRole('menu')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it('opens the edit page from the row menu', async () => {
    renderPage();
    await screen.findByRole('table');
    openMenu('Sara Ahmad');

    fireEvent.click(screen.getByRole('menuitem', { name: 'Edit' }));

    await screen.findByRole('heading', { name: 'Edit employee', level: 1 });
    expect(fetchMock.mock.calls.map(([url]) => url)).toContain('/api/employees/12');
  });

  it('opens the assignment page from the row menu of an inactive employee', async () => {
    renderPage();
    await screen.findByRole('table');
    openMenu('Team Manager');

    fireEvent.click(screen.getByRole('menuitem', { name: 'Department and manager' }));

    await screen.findByRole('heading', {
      name: 'Department and manager',
      level: 1,
    });
    expect(fetchMock.mock.calls.map(([url]) => url)).toContain('/api/employees/2');
  });

  it('lists the employees as cards with their row menu on a phone', async () => {
    vi.stubGlobal('matchMedia', () => ({
      matches: false,
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
    renderPage();

    const list = await screen.findByRole('list', { name: 'All employees' });
    expect(screen.queryByRole('table')).toBeNull();
    const [sara] = within(list).getAllByRole('listitem');
    within(sara).getByText('Finance');
    fireEvent.click(within(sara).getByRole('button', { name: 'Actions for Sara Ahmad' }));
    screen.getByRole('menu', { name: 'Actions for Sara Ahmad' });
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
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual(['/api/notifications/unread-count']);
  });

  describe('deactivate', () => {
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
      openMenu('Sara Ahmad');
      fireEvent.click(screen.getByRole('menuitem', { name: 'Deactivate' }));
      return screen.getByRole('dialog', { name: 'Deactivate employee' });
    }

    beforeEach(() => {
      fetchMock.mockImplementation(async () => json(LIST));
    });

    it('shows the action only for active employees other than the signed-in user', async () => {
      renderPage();
      await screen.findByRole('table');

      const itemsOf = (name: string) => {
        openMenu(name);
        const items = screen.getAllByRole('menuitem').map((item) => item.textContent);
        fireEvent.keyDown(document, { key: 'Escape' });
        return items;
      };
      expect(itemsOf('Sara Ahmad')).toEqual(['Edit', 'Department and manager', 'Deactivate']);
      expect(itemsOf('Team Manager')).toEqual(['Edit', 'Department and manager']);
      expect(itemsOf('System Admin')).toEqual(['Edit', 'Department and manager']);
    });

    it('opens a dialog with the name, and Cancel closes it without a request', async () => {
      const dialog = await openDialog();

      within(dialog).getByText('Sara Ahmad');
      expect(document.activeElement).toBe(within(dialog).getByRole('button', { name: 'Cancel' }));

      fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));

      expect(screen.queryByRole('dialog')).toBeNull();
      expect(deactivateCalls()).toHaveLength(0);
      expect(document.activeElement).toBe(
        screen.getByRole('button', { name: 'Actions for Sara Ahmad' }),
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

      const confirm = within(dialog).getByRole('button', {
        name: 'Deactivate',
      });
      expect(confirm.getAttribute('aria-busy')).toBe('true');
      expect((confirm as HTMLButtonElement).disabled).toBe(true);
      expect(deactivateCalls()).toEqual([
        ['/api/employees/12/deactivate', expect.objectContaining({ method: 'PATCH' })],
      ]);

      finish(json({ ...EMPLOYEES[0], status: false, departmentId: 3, managerId: 2 }));

      await screen.findByText('Employee Sara Ahmad was deactivated.');
      expect(screen.queryByRole('dialog')).toBeNull();
      await waitFor(() => {
        const saraRow = screen.getByRole('rowheader', { name: /Sara Ahmad/ }).closest('tr');
        within(saraRow as HTMLElement).getByText('Inactive');
      });
      const listCalls = fetchMock.mock.calls.filter(([url]) => url === '/api/employees');
      expect(listCalls).toHaveLength(2);
      openMenu('Sara Ahmad');
      expect(screen.queryByRole('menuitem', { name: 'Deactivate' })).toBeNull();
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
      expect(
        (
          within(dialog).getByRole('button', {
            name: 'Deactivate',
          }) as HTMLButtonElement
        ).disabled,
      ).toBe(false);
    });
  });
});
