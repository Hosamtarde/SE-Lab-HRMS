import { useState, type FormEvent, type ReactNode } from 'react';
import { apiRequest } from '../api/client';
import type { Role } from '../auth/AuthContext';
import { ErrorMessage } from '../components/ErrorMessage';
import { Loading } from '../components/Loading';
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

  // Props shared by the input or select of a field.
  function control(name: FieldName) {
    return {
      id: name,
      value: values[name],
      disabled: saving,
      onChange: (event: { target: { value: string } }) => {
        const { value } = event.target;
        setValues((current) => ({ ...current, [name]: value }));
      },
      'aria-invalid': Boolean(fieldErrors[name]),
      'aria-describedby': fieldErrors[name] ? `${name}-error` : undefined,
    };
  }

  function field(name: FieldName, label: string, children: ReactNode) {
    return (
      <div className="field">
        <label htmlFor={name}>{label}</label>
        {children}
        {fieldErrors[name] && (
          <p id={`${name}-error`} className="field-error">
            {fieldErrors[name]}
          </p>
        )}
      </div>
    );
  }

  return (
    <form className="employee-form" onSubmit={handleSubmit} noValidate>
      <h1>Add employee</h1>
      {serverError && <ErrorMessage message={serverError} />}
      {createdName && (
        <div className="success-message" role="status">
          {`Employee ${createdName} was created.`}
        </div>
      )}

      {field('firstName', 'First name', <input type="text" {...control('firstName')} />)}
      {field('lastName', 'Last name', <input type="text" {...control('lastName')} />)}
      {field('email', 'Email', <input type="email" autoComplete="off" {...control('email')} />)}
      {field(
        'password',
        'Password',
        <input type="password" autoComplete="new-password" {...control('password')} />,
      )}
      {field(
        'role',
        'Role',
        <select {...control('role')}>
          <option value="">Select a role</option>
          {ROLES.map((role) => (
            <option key={role} value={role}>
              {role}
            </option>
          ))}
        </select>,
      )}
      {field('position', 'Position', <input type="text" {...control('position')} />)}
      {field('hireDate', 'Hire date', <input type="date" {...control('hireDate')} />)}
      {field(
        'departmentId',
        'Department',
        <>
          {departments.loading && <Loading />}
          {departments.error && (
            <ErrorMessage message={`Could not load departments: ${departments.error}`} />
          )}
          <select {...control('departmentId')} disabled={saving || !departments.data}>
            <option value="">Select a department</option>
            {departments.data?.map(({ departmentId, departmentName }) => (
              <option key={departmentId} value={departmentId}>
                {departmentName}
              </option>
            ))}
          </select>
        </>,
      )}
      {field(
        'managerId',
        'Manager',
        <>
          {managers.loading && <Loading />}
          {managers.error && (
            <ErrorMessage message={`Could not load managers: ${managers.error}`} />
          )}
          <select {...control('managerId')} disabled={saving || !managers.data}>
            <option value="">Select a manager</option>
            {managers.data?.map(({ userId, firstName, lastName, role }) => (
              <option key={userId} value={userId}>
                {`${firstName} ${lastName} (${role})`}
              </option>
            ))}
          </select>
        </>,
      )}

      <button type="submit" disabled={saving}>
        {saving ? 'Adding employee...' : 'Add employee'}
      </button>
    </form>
  );
}
