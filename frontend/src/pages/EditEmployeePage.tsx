import { useState, type FormEvent } from 'react';
import { ArrowLeft, CircleCheck, Save } from 'lucide-react';
import { useParams } from 'react-router-dom';
import { apiRequest } from '../api/client';
import type { EmployeeDetails } from '../api/employees';
import { useAuth } from '../auth/AuthContext';
import { ErrorMessage } from '../components/ErrorMessage';
import { PageHeader } from '../components/layout/PageHeader';
import { Loading } from '../components/Loading';
import { Button, ButtonLink, ErrorState, Field, Input, Panel, Select } from '../components/ui';
import { useApi } from '../hooks/useApi';
import { emailError, hireDateError, roleError, ROLES, textError } from './employeeFormRules';

interface FormValues {
  firstName: string;
  lastName: string;
  email: string;
  role: string;
  position: string;
  hireDate: string;
}

type FieldName = keyof FormValues;
type FieldErrors = Partial<Record<FieldName, string>>;

function toFormValues(employee: EmployeeDetails): FormValues {
  return {
    firstName: employee.firstName,
    lastName: employee.lastName,
    email: employee.email,
    role: employee.role,
    position: employee.position ?? '',
    hireDate: employee.hireDate ?? '',
  };
}

function validate(values: FormValues): FieldErrors {
  return {
    firstName: textError('First name', values.firstName),
    lastName: textError('Last name', values.lastName),
    email: emailError(values.email),
    role: roleError(values.role),
    position: textError('Position', values.position),
    hireDate: hireDateError(values.hireDate),
  };
}

function BackLink() {
  return (
    <ButtonLink to="/employees" variant="secondary" icon={ArrowLeft}>
      Back to employees
    </ButtonLink>
  );
}

export function EditEmployeePage() {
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
    content = <EditEmployeeForm key={employee.data.userId} employee={employee.data} />;
  }

  return (
    <>
      <PageHeader title="Edit employee" actions={<BackLink />} />
      {content}
    </>
  );
}

function EditEmployeeForm({ employee }: { employee: EmployeeDetails }) {
  const { user } = useAuth();
  const [values, setValues] = useState<FormValues>(() => toFormValues(employee));
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [savedName, setSavedName] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const editingSelf = user?.userId === employee.userId;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const errors = validate(values);
    setFieldErrors(errors);
    setServerError(null);
    setSavedName(null);
    if (Object.values(errors).some(Boolean)) {
      return;
    }

    setSaving(true);
    try {
      const updated = await apiRequest<EmployeeDetails>(`/employees/${employee.userId}`, {
        method: 'PATCH',
        body: values,
      });
      setValues(toFormValues(updated));
      setSavedName(`${updated.firstName} ${updated.lastName}`);
    } catch (error) {
      setServerError(error instanceof Error ? error.message : String(error));
    } finally {
      setSaving(false);
    }
  }

  // Props shared by the input or select of a field. Field adds the id,
  // aria-invalid and aria-describedby.
  function control(name: FieldName) {
    return {
      value: values[name],
      disabled: saving,
      onChange: (event: { target: { value: string } }) => {
        const { value } = event.target;
        setValues((current) => ({ ...current, [name]: value }));
      },
    };
  }

  return (
    <form className="flex flex-col gap-6" onSubmit={handleSubmit} noValidate>
      {serverError && <ErrorMessage message={serverError} />}
      {savedName && (
        <div
          className="flex items-start gap-2.5 rounded-control border border-success-border bg-success-bg px-4 py-3 text-sm text-success"
          role="status"
        >
          <CircleCheck className="mt-0.5 size-4 shrink-0" strokeWidth={2} aria-hidden="true" />
          <span>{`Employee ${savedName} was updated.`}</span>
        </div>
      )}

      <Panel title="Personal and account details">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="First name" error={fieldErrors.firstName}>
            <Input type="text" {...control('firstName')} />
          </Field>
          <Field label="Last name" error={fieldErrors.lastName}>
            <Input type="text" {...control('lastName')} />
          </Field>
          <Field label="Email" error={fieldErrors.email}>
            <Input type="email" autoComplete="off" {...control('email')} />
          </Field>
          <Field
            label="Role"
            error={fieldErrors.role}
            hint={editingSelf ? 'You cannot change your own role.' : undefined}
          >
            <Select {...control('role')}>
              <option value="">Select a role</option>
              {ROLES.map((role) => (
                <option key={role} value={role}>
                  {role}
                </option>
              ))}
            </Select>
          </Field>
        </div>
      </Panel>

      <Panel title="Job and organization">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Position" error={fieldErrors.position}>
            <Input type="text" {...control('position')} />
          </Field>
          <Field label="Hire date" error={fieldErrors.hireDate}>
            <Input type="date" {...control('hireDate')} />
          </Field>
        </div>
      </Panel>

      <div className="flex justify-end">
        <Button type="submit" icon={Save} loading={saving}>
          {saving ? 'Saving changes...' : 'Save changes'}
        </Button>
      </div>
    </form>
  );
}
