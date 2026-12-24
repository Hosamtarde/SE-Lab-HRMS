import { useMemo, useState } from 'react';
import { Network, Pencil, UserMinus, UserPlus, Users } from 'lucide-react';
import { apiRequest } from '../api/client';
import type { EmployeeDetails, EmployeeListItem } from '../api/employees';
import { useAuth } from '../auth/useAuth';
import { EmployeeTable, type EmployeeRowAction } from '../components/employees/EmployeeTable';
import { PageHeader } from '../components/layout/PageHeader';
import {
  ButtonLink,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  Notice,
  Panel,
  SkeletonRows,
} from '../components/ui';
import { useApi } from '../hooks/useApi';

function countLabel(count: number): string {
  return count === 1 ? '1 employee' : `${count} employees`;
}

function fullName(employee: EmployeeListItem): string {
  return `${employee.firstName} ${employee.lastName}`;
}

function AddEmployeeLink() {
  return (
    <ButtonLink to="/employees/new" icon={UserPlus}>
      Add employee
    </ButtonLink>
  );
}

export function EmployeesPage() {
  const { user } = useAuth();
  const { data, loading, error, reload } = useApi<EmployeeListItem[]>('/employees');
  const [target, setTarget] = useState<EmployeeListItem | null>(null);
  const [deactivating, setDeactivating] = useState(false);
  const [dialogError, setDialogError] = useState<string | null>(null);
  const [deactivatedName, setDeactivatedName] = useState<string | null>(null);

  const rowActions = useMemo<EmployeeRowAction[]>(
    () => [
      {
        label: 'Edit',
        icon: Pencil,
        to: (employee) => `/employees/${employee.userId}/edit`,
      },
      {
        label: 'Department and manager',
        icon: Network,
        to: (employee) => `/employees/${employee.userId}/assignment`,
      },
      {
        label: 'Deactivate',
        icon: UserMinus,
        tone: 'danger',
        visible: (employee) => employee.status && employee.userId !== user?.userId,
        onSelect: (employee) => {
          setDialogError(null);
          setDeactivatedName(null);
          setTarget(employee);
        },
      },
    ],
    [user?.userId],
  );

  function closeDialog() {
    setTarget(null);
    setDialogError(null);
  }

  async function confirmDeactivate() {
    if (!target) {
      return;
    }
    setDeactivating(true);
    setDialogError(null);
    try {
      await apiRequest<EmployeeDetails>(`/employees/${target.userId}/deactivate`, {
        method: 'PATCH',
      });
      setDeactivatedName(fullName(target));
      setTarget(null);
      reload();
    } catch (requestError) {
      setDialogError(requestError instanceof Error ? requestError.message : String(requestError));
    } finally {
      setDeactivating(false);
    }
  }

  let content;
  if (loading) {
    content = <SkeletonRows rows={5} />;
  } else if (error) {
    content = <ErrorState title="Could not load employees" description={error} onRetry={reload} />;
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
    content = <EmployeeTable employees={data} actions={rowActions} />;
  }

  return (
    <>
      <PageHeader title="Employees" actions={<AddEmployeeLink />} />
      {deactivatedName && (
        <div className="mb-6">
          <Notice message={`Employee ${deactivatedName} was deactivated.`} />
        </div>
      )}
      <Panel
        title="All employees"
        flush
        footer={
          data && data.length > 0 ? (
            <p className="text-sm text-ink-600">{countLabel(data.length)}</p>
          ) : undefined
        }
      >
        {content}
      </Panel>
      <ConfirmDialog
        open={target !== null}
        title="Deactivate employee"
        message={
          target && (
            <p>
              <span className="font-medium text-ink-900">{fullName(target)}</span> will no longer be
              able to sign in. Their records are kept.
            </p>
          )
        }
        confirmLabel="Deactivate"
        loading={deactivating}
        error={dialogError}
        onConfirm={confirmDeactivate}
        onCancel={closeDialog}
      />
    </>
  );
}
