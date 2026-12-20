import { useState, type FormEvent } from 'react';
import { CircleCheck, UserPlus } from 'lucide-react';
import { apiRequest } from '../api/client';
import type { Role } from '../auth/AuthContext';
import { ErrorMessage } from '../components/ErrorMessage';
import { PageHeader } from '../components/layout/PageHeader';
import { Loading } from '../components/Loading';
import { Button, Field, Input, Panel, Select } from '../components/ui';
import { useApi } from '../hooks/useApi';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const ROLES: Role[] = ['Employee', 'Manager', 'HR Admin'];

const EMPTY_FORM = {
  firstName: '',
  lastName: '',
  email: '',
  password: '',
  role: '',
  position: '',
  hireDate: '',
  departmentId: '',
  managerId: '',
};

type FormValues = typeof EMPTY_FORM;
type FieldName = keyof FormValues;
type FieldErrors = Partial<Record<FieldName, string>>;

interface Department {
  departmentId: number;
  departmentName: string;
}

interface ManagerOption {
  userId: number;
  firstName: string;
  lastName: string;
  role: Role;
}

interface CreatedEmployee {
  firstName: string;
  lastName: string;
}

function textError(label: string, value: string): string | undefined {
  if (!value.trim()) {
    return `${label} is required.`;
  }
  if (value.trim().length > 50) {
    return `${label} must be at most 50 characters.`;
  }
  return undefined;
}

function emailError(email: string): string | undefined {
  if (!email) {
    return 'Email is required.';
  }
  if (!EMAIL_PATTERN.test(email)) {
    return 'Enter a valid email address.';
  }
  if (email.length > 100) {
    return 'Email must be at most 100 characters.';
  }
  return undefined;
}

// The same rules as in the backend DTO.
function validate(values: FormValues): FieldErrors {
  return {
    firstName: textError('First name', values.firstName),
    lastName: textError('Last name', values.lastName),
    email: emailError(values.email),
    password:
      values.password.length < 8 ? 'Password must be at least 8 characters.' : undefined,
    role: values.role ? undefined : 'Role is required.',
    position: textError('Position', values.position),
    hireDate: DATE_PATTERN.test(values.hireDate) ? undefined : 'Enter a valid hire date.',
    departmentId: values.departmentId ? undefined : 'Department is required.',
    managerId: values.managerId ? undefined : 'Manager is required.',
  };
}

export function AddEmployeePage() {
  const departments = useApi<Department[]>('/departments');
  const managers = useApi<ManagerOption[]>('/employees/managers');
  const [values, setValues] = useState<FormValues>(EMPTY_FORM);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [createdName, setCreatedName] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const errors = validate(values);
    setFieldErrors(errors);
    setServerError(null);
    setCreatedName(null);
    if (Object.values(errors).some(Boolean)) {
      return;
    }

    setSaving(true);
    try {
      const employee = await apiRequest<CreatedEmployee>('/employees', {
        method: 'POST',
        body: {
          ...values,
          departmentId: Number(values.departmentId),
          managerId: Number(values.managerId),
        },
      });
      setCreatedName(`${employee.firstName} ${employee.lastName}`);
      setValues(EMPTY_FORM);
      // A new Manager or HR Admin can be selected for the next employee.
      if (values.role !== 'Employee') {
        managers.reload();
      }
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
    <>
      <PageHeader title="Add employee" />
      <form className="flex flex-col gap-6" onSubmit={handleSubmit} noValidate>
        {serverError && <ErrorMessage message={serverError} />}
        {createdName && (
          <div
            className="flex items-start gap-2.5 rounded-control border border-success-border bg-success-bg px-4 py-3 text-sm text-success"
            role="status"
          >
            <CircleCheck className="mt-0.5 size-4 shrink-0" strokeWidth={2} aria-hidden="true" />
            <span>{`Employee ${createdName} was created.`}</span>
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
            <Field label="Password" error={fieldErrors.password}>
              <Input type="password" autoComplete="new-password" {...control('password')} />
            </Field>
            <Field label="Role" error={fieldErrors.role}>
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
            <div className="flex flex-col gap-2">
              <Field label="Department" error={fieldErrors.departmentId}>
                <Select {...control('departmentId')} disabled={saving || !departments.data}>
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
                <Select {...control('managerId')} disabled={saving || !managers.data}>
                  <option value="">Select a manager</option>
                  {managers.data?.map(({ userId, firstName, lastName, role }) => (
                    <option key={userId} value={userId}>
                      {`${firstName} ${lastName} (${role})`}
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
          <Button type="submit" icon={UserPlus} loading={saving}>
            {saving ? 'Adding employee...' : 'Add employee'}
          </Button>
        </div>
      </form>
    </>
  );
}
