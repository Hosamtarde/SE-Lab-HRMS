import { useRef } from 'react';
import { Ellipsis, type LucideIcon } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import type { EmployeeListItem } from '../../api/employees';
import { cn } from '../../lib/cn';
import { Badge, DataTable, MenuDivider, MenuItem, PersonCell, Popover, type Column } from '../ui';
import { ROLE_TONES } from './roleTones';

interface RowActionBase {
  label: string;
  icon: LucideIcon;
  tone?: 'default' | 'danger';
  visible?: (employee: EmployeeListItem) => boolean;
}

export type EmployeeRowAction = RowActionBase &
  (
    | { to: (employee: EmployeeListItem) => string; onSelect?: never }
    | { onSelect: (employee: EmployeeListItem) => void; to?: never }
  );

const fullName = (employee: EmployeeListItem) => `${employee.firstName} ${employee.lastName}`;

function RowMenu({
  employee,
  actions,
}: {
  employee: EmployeeListItem;
  actions: EmployeeRowAction[];
}) {
  const navigate = useNavigate();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const name = fullName(employee);
  const shown = actions.filter((action) => action.visible?.(employee) ?? true);

  return (
    <Popover
      fixed
      className="w-60 p-1.5"
      wrapperClassName="inline-flex"
      trigger={({ open, toggle, id }) => (
        <button
          ref={triggerRef}
          type="button"
          onClick={toggle}
          aria-label={`Actions for ${name}`}
          aria-haspopup="menu"
          aria-expanded={open}
          aria-controls={open ? id : undefined}
          className={cn(
            'inline-flex size-9 items-center justify-center rounded-control text-ink-600 transition-colors hover:bg-ink-100 hover:text-ink-900',
            open && 'bg-ink-100 text-ink-900',
          )}
        >
          <Ellipsis className="size-5" strokeWidth={1.75} aria-hidden="true" />
        </button>
      )}
    >
      {(close) => (
        <div role="menu" aria-label={`Actions for ${name}`}>
          {shown.map((action, index) => (
            <div key={action.label}>
              {action.tone === 'danger' && index > 0 && <MenuDivider />}
              <MenuItem
                icon={action.icon}
                tone={action.tone}
                onSelect={() => {
                  close();
                  if (action.to) {
                    navigate(action.to(employee));
                  } else {
                    triggerRef.current?.focus();
                    action.onSelect(employee);
                  }
                }}
              >
                {action.label}
              </MenuItem>
            </div>
          ))}
        </div>
      )}
    </Popover>
  );
}

interface EmployeeTableProps {
  employees: EmployeeListItem[];
  actions: EmployeeRowAction[];
}

export function EmployeeTable({ employees, actions }: EmployeeTableProps) {
  const columns: Column<EmployeeListItem>[] = [
    {
      key: 'employee',
      header: 'Employee',
      mobile: 'primary',
      cell: (employee) => <PersonCell name={fullName(employee)} subtitle={employee.email} />,
    },
    {
      key: 'department',
      header: 'Department',
      cell: (employee) => <span className="text-ink-800">{employee.departmentName}</span>,
    },
    {
      key: 'role',
      header: 'Role',
      cell: (employee) => (
        <Badge tone={ROLE_TONES[employee.role]} dot>
          {employee.role}
        </Badge>
      ),
    },
    {
      key: 'position',
      header: 'Position',
      cell: (employee) => <span className="text-ink-800">{employee.position ?? '-'}</span>,
    },
    {
      key: 'manager',
      header: 'Manager',
      cell: (employee) => (
        <span className="whitespace-nowrap text-ink-800">{employee.managerName}</span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      cell: (employee) => (
        <Badge tone={employee.status ? 'success' : 'neutral'} dot>
          {employee.status ? 'Active' : 'Inactive'}
        </Badge>
      ),
    },
    {
      key: 'actions',
      header: <span className="sr-only">Actions</span>,
      align: 'end',
      mobile: 'aside',
      className: 'w-14',
      cell: (employee) => <RowMenu employee={employee} actions={actions} />,
    },
  ];

  return (
    <DataTable
      columns={columns}
      rows={employees}
      rowKey={(employee) => employee.userId}
      caption="All employees"
    />
  );
}
