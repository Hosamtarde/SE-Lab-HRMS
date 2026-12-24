import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { DataTable, type Column } from './DataTable';

interface Row {
  id: number;
  name: string;
  team: string;
  status: string;
}

const rows: Row[] = [
  { id: 1, name: 'Sara Ahmad', team: 'Finance', status: 'Active' },
  { id: 2, name: 'Omar Khalil', team: 'Sales', status: 'Inactive' },
];

const columns: Column<Row>[] = [
  { key: 'name', header: 'Name', mobile: 'primary', cell: (row) => row.name },
  { key: 'team', header: 'Team', cell: (row) => row.team },
  { key: 'status', header: 'Status', mobile: 'aside', cell: (row) => row.status },
  { key: 'note', header: 'Note', mobile: 'hidden', cell: () => 'hidden on phones' },
  {
    key: 'actions',
    header: 'Actions',
    align: 'end',
    mobile: 'footer',
    cell: (row) => <button type="button">{`Open ${row.name}`}</button>,
  },
];

function mockWidth(wide: boolean) {
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => ({
      matches: wide,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
}

describe('DataTable', () => {
  it('renders a captioned table with a row header per row on wide screens', () => {
    render(<DataTable caption="People" columns={columns} rows={rows} rowKey={(row) => row.id} />);

    const table = screen.getByRole('table', { name: 'People' });
    const headers = within(table)
      .getAllByRole('columnheader')
      .map((cell) => cell.textContent);
    expect(headers).toEqual(['Name', 'Team', 'Status', 'Note', 'Actions']);
    const bodyRows = within(table).getAllByRole('row').slice(1);
    expect(bodyRows).toHaveLength(2);
    within(bodyRows[1]).getByRole('rowheader', { name: 'Omar Khalil' });
    expect(within(bodyRows[1]).getAllByRole('cell')[3].className).toContain('text-right');
  });

  it('uses the first column as the row header when no column is primary', () => {
    render(
      <DataTable
        caption="Teams"
        columns={columns.slice(1, 3)}
        rows={rows}
        rowKey={(row) => row.id}
      />,
    );

    screen.getByRole('rowheader', { name: 'Finance' });
  });

  it('renders cards on narrow screens with the aside, the details and the footer', () => {
    mockWidth(false);
    render(<DataTable caption="People" columns={columns} rows={rows} rowKey={(row) => row.id} />);

    expect(screen.queryByRole('table')).toBeNull();
    const items = within(screen.getByRole('list', { name: 'People' })).getAllByRole('listitem');
    expect(items).toHaveLength(2);
    within(items[0]).getByText('Sara Ahmad');
    within(items[0]).getByText('Active');
    within(items[0]).getByText('Team');
    within(items[0]).getByText('Finance');
    within(items[0]).getByRole('button', { name: 'Open Sara Ahmad' });
    expect(within(items[0]).queryByText('hidden on phones')).toBeNull();
  });

  it('renders narrow cards without optional parts', () => {
    mockWidth(false);
    render(
      <DataTable
        caption="Names"
        columns={columns.slice(0, 1)}
        rows={rows}
        rowKey={(row) => row.id}
      />,
    );

    const items = screen.getAllByRole('listitem');
    expect(items[0].textContent).toBe('Sara Ahmad');
  });

  it('switches to the table on wide screens', () => {
    mockWidth(true);
    render(<DataTable caption="People" columns={columns} rows={rows} rowKey={(row) => row.id} />);

    screen.getByRole('table', { name: 'People' });
  });
});

describe('DataTable row links', () => {
  const linked = (wide: boolean) => {
    mockWidth(wide);
    render(
      <MemoryRouter>
        <DataTable
          caption="People"
          columns={columns.slice(0, 3)}
          rows={rows}
          rowKey={(row) => row.id}
          rowHref={(row) => `/people/${row.id}`}
          rowLabel={(row) => `Open ${row.name}`}
        />
      </MemoryRouter>,
    );
  };

  it('makes the primary cell a link that covers the row on wide screens', () => {
    linked(true);

    const link = screen.getByRole('link', { name: 'Open Omar Khalil' });
    expect(link.getAttribute('href')).toBe('/people/2');
    expect(link.closest('th')).not.toBeNull();
    expect(link.className).toContain('after:absolute');
    expect(screen.getAllByRole('row')[1].className).toContain('group');
    expect(screen.getByText('Finance').className).toContain('pointer-events-none');
  });

  it('makes the whole card a link on phones', () => {
    linked(false);

    const link = screen.getByRole('link', { name: 'Open Sara Ahmad' });
    expect(link.getAttribute('href')).toBe('/people/1');
    within(link).getByText('Finance');
  });
});

describe('DataTable sorting', () => {
  const sortable: Column<Row>[] = [
    { ...columns[0], sort: (a, b) => a.name.localeCompare(b.name) },
    columns[1],
  ];

  it('turns sortable headers into buttons and marks the sorted column', () => {
    mockWidth(true);
    const onSort = vi.fn();
    render(
      <DataTable
        caption="People"
        columns={sortable}
        rows={rows}
        rowKey={(row) => row.id}
        sort={{ key: 'name', dir: 'desc' }}
        onSort={onSort}
      />,
    );

    const name = screen.getByRole('columnheader', { name: 'Name' });
    expect(name.getAttribute('aria-sort')).toBe('descending');
    fireEvent.click(within(name).getByRole('button', { name: 'Name' }));
    expect(onSort).toHaveBeenCalledWith('name');
    const team = screen.getByRole('columnheader', { name: 'Team' });
    expect(team.getAttribute('aria-sort')).toBeNull();
    expect(within(team).queryByRole('button')).toBeNull();
  });

  it('marks an ascending sort and keeps plain headers without a sort handler', () => {
    mockWidth(true);
    const { rerender } = render(
      <DataTable
        caption="People"
        columns={sortable}
        rows={rows}
        rowKey={(row) => row.id}
        sort={{ key: 'name', dir: 'asc' }}
        onSort={vi.fn()}
      />,
    );
    expect(screen.getByRole('columnheader', { name: 'Name' }).getAttribute('aria-sort')).toBe(
      'ascending',
    );

    rerender(
      <DataTable caption="People" columns={sortable} rows={rows} rowKey={(row) => row.id} />,
    );
    expect(screen.queryByRole('button', { name: 'Name' })).toBeNull();
  });
});
