import type { LucideIcon } from 'lucide-react';
import type { EmployeeListItem } from '../../api/employees';
import type { Role } from '../../auth/AuthContext';
import { Badge, Button, ButtonLink, type BadgeTone, type ButtonVariant } from '../ui';

interface RowActionBase {
  label: string;
  icon?: LucideIcon;
  variant?: ButtonVariant;
  // Leave out to show the action on every row.
  visible?: (employee: EmployeeListItem) => boolean;
}

// An action in the actions cell of a row: a link (to) or a button (onSelect).
// Add an entry to show another action; the table itself does not change.
export type EmployeeRowAction = RowActionBase &
  (
    | { to: (employee: EmployeeListItem) => string; onSelect?: never }
    | { onSelect: (employee: EmployeeListItem) => void; to?: never }
  );

export const ROLE_TONES: Record<Role, BadgeTone> = {
  Employee: 'neutral',
  Manager: 'info',
  'HR Admin': 'brand',
};

const COLUMNS = ['Name', 'Email', 'Role', 'Position', 'Department', 'Manager', 'Status'];

interface EmployeeTableProps {
  employees: EmployeeListItem[];
  actions: EmployeeRowAction[];
}

export function EmployeeTable({ employees, actions }: EmployeeTableProps) {
  return (
    // Wide tables scroll inside this box, never the whole page.
    <div className="overflow-x-auto rounded-control border border-ink-200">
      <table className="w-full min-w-[960px] border-collapse text-left text-sm">
        <thead className="bg-ink-50 text-xs font-semibold uppercase tracking-wide text-ink-600">
          <tr>
            {COLUMNS.map((column) => (
              <th key={column} scope="col" className="px-4 py-3">
                {column}
              </th>
            ))}
            <th scope="col" className="px-4 py-3 text-right">
              Actions
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-ink-100 text-ink-900">
          {employees.map((employee) => {
            const name = `${employee.firstName} ${employee.lastName}`;
            return (
              <tr key={employee.userId} className="hover:bg-ink-50">
                <th scope="row" className="whitespace-nowrap px-4 py-3 font-medium">
                  {name}
                </th>
                <td className="px-4 py-3 text-ink-700">{employee.email}</td>
                <td className="px-4 py-3">
                  <Badge tone={ROLE_TONES[employee.role]}>{employee.role}</Badge>
                </td>
                <td className="px-4 py-3">{employee.position ?? '-'}</td>
                <td className="px-4 py-3">{employee.departmentName}</td>
                <td className="whitespace-nowrap px-4 py-3">{employee.managerName}</td>
                <td className="px-4 py-3">
                  <Badge tone={employee.status ? 'success' : 'danger'}>
                    {employee.status ? 'Active' : 'Inactive'}
                  </Badge>
                </td>
                <td className="px-4 py-3">
                  <div className="flex justify-end gap-2">
                    {actions
                      .filter((action) => action.visible?.(employee) ?? true)
                      .map((action) => {
                        const shared = {
                          variant: action.variant ?? 'secondary',
                          size: 'sm',
                          icon: action.icon,
                          'aria-label': `${action.label} ${name}`,
                        } as const;
                        return action.to ? (
                          <ButtonLink key={action.label} to={action.to(employee)} {...shared}>
                            {action.label}
                          </ButtonLink>
                        ) : (
                          <Button
                            key={action.label}
                            onClick={() => action.onSelect(employee)}
                            {...shared}
                          >
                            {action.label}
                          </Button>
                        );
                      })}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
