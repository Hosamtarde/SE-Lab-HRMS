import { Pencil, UserPlus, Users } from 'lucide-react';
import type { EmployeeListItem } from '../api/employees';
import { EmployeeTable, type EmployeeRowAction } from '../components/employees/EmployeeTable';
import { PageHeader } from '../components/layout/PageHeader';
import { Loading } from '../components/Loading';
import { ButtonLink, EmptyState, ErrorState, Panel } from '../components/ui';
import { useApi } from '../hooks/useApi';

const ROW_ACTIONS: EmployeeRowAction[] = [
  { label: 'Edit', icon: Pencil, to: (employee) => `/employees/${employee.userId}/edit` },
];

function countLabel(count: number): string {
  return count === 1 ? '1 employee' : `${count} employees`;
}

function AddEmployeeLink() {
  return (
    <ButtonLink to="/employees/new" icon={UserPlus}>
      Add employee
    </ButtonLink>
  );
}

export function EmployeesPage() {
  const { data, loading, error, reload } = useApi<EmployeeListItem[]>('/employees');

  let content;
  if (loading) {
    content = <Loading />;
  } else if (error) {
    content = (
      <ErrorState title="Could not load employees" description={error} onRetry={reload} />
    );
  } else if (!data || data.length === 0) {
    content = (
      <EmptyState
        icon={Users}
        title="No employees yet"
        description="Employees you add will be listed here."
        action={<AddEmployeeLink />}
      />
    );
  } else {
    content = <EmployeeTable employees={data} actions={ROW_ACTIONS} />;
  }

  return (
    <>
      <PageHeader title="Employees" actions={<AddEmployeeLink />} />
      <Panel
        title="All employees"
        description={data && data.length > 0 ? countLabel(data.length) : undefined}
      >
        {content}
      </Panel>
    </>
  );
}
