import { useState, type FormEvent } from 'react';
import { ArrowLeft, CircleCheck, Save } from 'lucide-react';
import { useParams } from 'react-router-dom';
import { apiRequest } from '../api/client';
import type {
  Department,
  EmployeeAssignment,
  EmployeeDetails,
  ManagerOption,
} from '../api/employees';
import { ROLE_TONES } from '../components/employees/EmployeeTable';
import { ErrorMessage } from '../components/ErrorMessage';
import { PageHeader } from '../components/layout/PageHeader';
import { Loading } from '../components/Loading';
import { Badge, Button, ButtonLink, ErrorState, Field, Panel, Select } from '../components/ui';
import { useApi } from '../hooks/useApi';

interface FormValues {
  departmentId: string;
  managerId: string;
}

type FieldErrors = Partial<Record<keyof FormValues, string>>;

function toFormValues(employee: EmployeeDetails): FormValues {
  return {
    departmentId: String(employee.departmentId),
    managerId: String(employee.managerId),
  };
}

function fullName(person: { firstName: string; lastName: string }): string {
  return `${person.firstName} ${person.lastName}`;
}

function BackLink() {
  return (
    <ButtonLink to="/employees" variant="secondary" icon={ArrowLeft}>
      Back to employees
    </ButtonLink>
  );
}

export function EmployeeAssignmentPage() {
  const { id } = useParams();
  const employee = useApi<EmployeeDetails>(`/employees/${id}`);

  let content;
  if (employee.loading) {
    content = <Loading />;
  } else if (employee.error || !employee.data) {
    content = (
      <Panel>
        <ErrorState
          title="Could not open this employee"
          description={employee.error}
          onRetry={employee.reload}
        />
      </Panel>
    );
  } else {
    // The key gives a fresh form, prefilled again, when another employee opens.
    content = <AssignmentForm key={employee.data.userId} employee={employee.data} />;
  }

  return (
    <>
      <PageHeader title="Department and manager" actions={<BackLink />} />
      {content}
    </>
  );
}

function AssignmentForm({ employee }: { employee: EmployeeDetails }) {
  const departments = useApi<Department[]>('/departments');
  const managers = useApi<ManagerOption[]>('/employees/managers');
  const [current, setCurrent] = useState(employee);
  const [values, setValues] = useState<FormValues>(() => toFormValues(employee));
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [savedMessage, setSavedMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Nobody manages themself, except the HR Admin at the top of the hierarchy.
  const managerOptions = (managers.data ?? []).filter(
    (manager) => manager.userId !== employee.userId || employee.role === 'HR Admin',
  );
  // A manager who is no longer in the list (e.g. deactivated) must be replaced.
  const managerValue = managerOptions.some(({ userId }) => String(userId) === values.managerId)
    ? values.managerId
    : '';

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const errors: FieldErrors = {
      departmentId: values.departmentId ? undefined : 'Department is required.',
      managerId: managerValue ? undefined : 'Manager is required.',
    };
    setFieldErrors(errors);
    setServerError(null);
    setSavedMessage(null);
    if (errors.departmentId || errors.managerId) {
      return;
    }

    setSaving(true);
    try {
      const body: EmployeeAssignment = {
        departmentId: Number(values.departmentId),
        managerId: Number(managerValue),
      };
      const updated = await apiRequest<EmployeeDetails>(
        `/employees/${employee.userId}/assignment`,
        { method: 'PATCH', body },
      );
      setCurrent(updated);
      setValues(toFormValues(updated));
      setSavedMessage(
        `${fullName(updated)} now works in ${updated.departmentName}, managed by ${updated.managerName}.`,
      );
    } catch (error) {
      setServerError(error instanceof Error ? error.message : String(error));
    } finally {
      setSaving(false);
    }
  }

  function onChange(name: keyof FormValues) {
    return (event: { target: { value: string } }) => {
      const { value } = event.target;
      setValues((previous) => ({ ...previous, [name]: value }));
    };
  }

  return (
    <form className="flex flex-col gap-6" onSubmit={handleSubmit} noValidate>
      {serverError && <ErrorMessage message={serverError} />}
      {savedMessage && (
        <div
          className="flex items-start gap-2.5 rounded-control border border-success-border bg-success-bg px-4 py-3 text-sm text-success"
          role="status"
        >
          <CircleCheck className="mt-0.5 size-4 shrink-0" strokeWidth={2} aria-hidden="true" />
          <span>{savedMessage}</span>
        </div>
      )}

      <Panel title="Employee">
        <dl className="grid gap-4 text-sm sm:grid-cols-2">
          <div className="flex flex-col gap-1">
            <dt className="text-ink-600">Name</dt>
            <dd className="font-medium text-ink-900">{fullName(current)}</dd>
          </div>
          <div className="flex flex-col items-start gap-1">
            <dt className="text-ink-600">Role</dt>
            <dd>
              <Badge tone={ROLE_TONES[current.role]}>{current.role}</Badge>
            </dd>
          </div>
          <div className="flex flex-col gap-1">
            <dt className="text-ink-600">Current department</dt>
            <dd className="text-ink-900">{current.departmentName}</dd>
          </div>
          <div className="flex flex-col gap-1">
            <dt className="text-ink-600">Current manager</dt>
            <dd className="text-ink-900">{current.managerName}</dd>
          </div>
        </dl>
      </Panel>

      <Panel
        title="Department and manager"
        description="Every employee belongs to one department and has one manager."
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-2">
            <Field label="Department" error={fieldErrors.departmentId}>
              <Select
                value={values.departmentId}
                onChange={onChange('departmentId')}
                disabled={saving || !departments.data}
              >
                <option value="">Select a department</option>
                {departments.data?.map(({ departmentId, departmentName }) => (
                  <option key={departmentId} value={departmentId}>
                    {departmentName}
                  </option>
                ))}
              </Select>
            </Field>
            {departments.loading && <Loading />}
            {departments.error && (
              <ErrorMessage message={`Could not load departments: ${departments.error}`} />
            )}
          </div>
          <div className="flex flex-col gap-2">
            <Field label="Manager" error={fieldErrors.managerId}>
              <Select
                value={managerValue}
                onChange={onChange('managerId')}
                disabled={saving || !managers.data}
              >
                <option value="">Select a manager</option>
                {managerOptions.map((manager) => (
                  <option key={manager.userId} value={manager.userId}>
                    {`${fullName(manager)} (${manager.role})`}
                  </option>
                ))}
              </Select>
            </Field>
            {managers.loading && <Loading />}
            {managers.error && (
              <ErrorMessage message={`Could not load managers: ${managers.error}`} />
            )}
          </div>
        </div>
      </Panel>

      <div className="flex justify-end">
        <Button
          type="submit"
          icon={Save}
          loading={saving}
          disabled={!departments.data || !managers.data}
        >
          {saving ? 'Saving...' : 'Save'}
        </Button>
      </div>
    </form>
  );
}
