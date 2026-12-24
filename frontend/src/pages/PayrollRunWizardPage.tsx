import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check } from 'lucide-react';
import { ApiError, apiRequest } from '../api/client';
import type { EmployeeListItem } from '../api/employees';
import type { NewPayslip, Payslip } from '../api/payroll';
import { ErrorMessage } from '../components/ErrorMessage';
import { PageHeader } from '../components/layout/PageHeader';
import { Money } from '../components/payroll/PayrollParts';
import {
  Badge,
  Button,
  DataTable,
  DescriptionList,
  ErrorState,
  Field,
  Input,
  Panel,
  PersonCell,
  Select,
  SkeletonRows,
} from '../components/ui';
import { useApi } from '../hooks/useApi';
import { cn } from '../lib/cn';
import {
  currentMonth,
  formatMonth,
  isMoneyText,
  isMonth,
  MONEY_ERROR,
  moneyOf,
  netOf,
  sumMoney,
} from '../lib/money';

const STEPS = ['Month', 'Review', 'Confirm'];
const NEGATIVE_NET = 'The deductions must not be greater than the basic salary plus the bonuses.';

interface Amounts {
  basic: string;
  bonus: string;
  deductions: string;
}

const EMPTY: Amounts = { basic: '', bonus: '', deductions: '' };

const fullName = (employee: EmployeeListItem) => `${employee.firstName} ${employee.lastName}`;
const optionalMoney = (text: string) => text.trim() === '' || isMoneyText(text);
const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error));

function problemOf(amounts: Amounts): string | null {
  if (
    !isMoneyText(amounts.basic) ||
    !optionalMoney(amounts.bonus) ||
    !optionalMoney(amounts.deductions)
  ) {
    return MONEY_ERROR;
  }
  return netOf(moneyOf(amounts.basic), moneyOf(amounts.bonus), moneyOf(amounts.deductions)) < 0
    ? NEGATIVE_NET
    : null;
}

export function PayrollRunWizardPage() {
  const employees = useApi<EmployeeListItem[]>('/employees');
  return (
    <>
      <PageHeader title="Run payroll" />
      {employees.loading ? (
        <Panel flush>
          <SkeletonRows rows={3} />
        </Panel>
      ) : employees.error || !employees.data ? (
        <Panel>
          <ErrorState
            title="Could not load the employees"
            description={employees.error}
            onRetry={employees.reload}
          />
        </Panel>
      ) : (
        <Wizard
          employees={employees.data
            .filter((employee) => employee.status)
            .sort((a, b) => fullName(a).localeCompare(fullName(b)))}
        />
      )}
    </>
  );
}

function Wizard({ employees }: { employees: EmployeeListItem[] }) {
  const navigate = useNavigate();
  const [step, setStep] = useState(1);
  const [month, setMonth] = useState(currentMonth());
  const [scope, setScope] = useState<'all' | 'one'>('all');
  const [employeeId, setEmployeeId] = useState(String(employees[0]?.userId ?? ''));
  const [bonus, setBonus] = useState('');
  const [existing, setExisting] = useState<Set<number>>(new Set());
  const [amounts, setAmounts] = useState<Record<number, Amounts>>({});
  const [checking, setChecking] = useState(false);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const rowOf = (userId: number) => amounts[userId] ?? EMPTY;
  const bonusValid = optionalMoney(bonus);
  const lines = useMemo(
    () =>
      scope === 'all'
        ? employees
        : employees.filter((employee) => String(employee.userId) === employeeId),
    [employees, scope, employeeId],
  );
  const included = lines.filter((employee) => !existing.has(employee.userId));
  const skipped = lines.length - included.length;
  const problems = included.map((employee) => problemOf(rowOf(employee.userId))).filter(Boolean);
  const blocked = included.length === 0 || problems.length > 0 || (scope === 'one' && skipped > 0);
  const netFor = (userId: number) => {
    const row = rowOf(userId);
    return netOf(moneyOf(row.basic), moneyOf(row.bonus), moneyOf(row.deductions));
  };
  const totalNet = sumMoney(
    included.map((employee) => (problemOf(rowOf(employee.userId)) ? 0 : netFor(employee.userId))),
  );
  const totalBonuses = sumMoney(included.map((employee) => moneyOf(rowOf(employee.userId).bonus)));

  async function review() {
    setChecking(true);
    setError(null);
    try {
      const payslips = await apiRequest<Payslip[]>(`/payroll?month=${month}`);
      setExisting(new Set(payslips.map((payslip) => payslip.userId)));
      setAmounts((old) => {
        const next: Record<number, Amounts> = {};
        for (const employee of lines) {
          next[employee.userId] = {
            basic: old[employee.userId]?.basic ?? '',
            bonus,
            deductions: old[employee.userId]?.deductions ?? '',
          };
        }
        return next;
      });
      setStep(2);
    } catch (caught) {
      setError(errorText(caught));
    }
    setChecking(false);
  }

  function change(userId: number, field: keyof Amounts, value: string) {
    setAmounts((old) => ({ ...old, [userId]: { ...old[userId], [field]: value } }));
  }

  async function submit() {
    setRunning(true);
    setError(null);
    let issued = 0;
    let alreadyIssued = 0;
    const failures: string[] = [];
    for (const employee of included) {
      const row = rowOf(employee.userId);
      const body: NewPayslip = {
        userId: employee.userId,
        salaryMonth: month,
        basicSalary: moneyOf(row.basic),
        bonuses: moneyOf(row.bonus),
        deductions: moneyOf(row.deductions),
      };
      try {
        await apiRequest<Payslip>('/payroll', { method: 'POST', body });
        issued += 1;
      } catch (caught) {
        if (caught instanceof ApiError && caught.status === 409) {
          alreadyIssued += 1;
        } else {
          failures.push(`${fullName(employee)}: ${errorText(caught)}`);
        }
      }
    }
    setRunning(false);
    if (issued === 0) {
      setError(failures[0] ?? 'Every employee already has a payslip for this month.');
      return;
    }
    const notSent = alreadyIssued + failures.length;
    navigate(`/payroll/runs/${month}`, {
      state: {
        notice: `Payroll for ${formatMonth(month)} was issued to ${issued} ${issued === 1 ? 'employee' : 'employees'}.${notSent ? ` ${notSent} skipped.` : ''}`,
      },
    });
  }

  const moneyInput = (employee: EmployeeListItem, field: keyof Amounts, label: string) => (
    <Input
      type="number"
      min="0"
      step="0.01"
      inputMode="decimal"
      aria-label={`${label} for ${fullName(employee)}`}
      aria-invalid={
        field === 'basic'
          ? !isMoneyText(rowOf(employee.userId)[field])
          : !optionalMoney(rowOf(employee.userId)[field])
      }
      value={rowOf(employee.userId)[field]}
      onChange={(event) => change(employee.userId, field, event.target.value)}
      className="w-full md:w-32"
    />
  );

  return (
    <>
      <ol className="mb-6 flex items-center gap-3" aria-label="Run payroll">
        {STEPS.map((label, index) => (
          <li
            key={label}
            aria-current={step === index + 1 ? 'step' : undefined}
            className="flex items-center gap-2 text-sm"
          >
            <span
              className={cn(
                'tabular grid size-7 place-items-center rounded-full font-semibold',
                step > index + 1
                  ? 'bg-success text-white'
                  : step === index + 1
                    ? 'bg-brand-700 text-white'
                    : 'bg-ink-100 text-ink-600',
              )}
            >
              {step > index + 1 ? <Check className="size-4" aria-hidden="true" /> : index + 1}
            </span>
            <span className={cn(step === index + 1 ? 'font-medium text-ink-900' : 'text-ink-600')}>
              {label}
            </span>
            {index < STEPS.length - 1 && (
              <span className="mx-1 h-px w-6 bg-ink-200 sm:w-12" aria-hidden="true" />
            )}
          </li>
        ))}
      </ol>
      {error && (
        <div className="mb-6">
          <ErrorMessage message={error} />
        </div>
      )}
      {step === 1 && (
        <Panel title="Payroll month">
          <div className="grid max-w-2xl gap-4 sm:grid-cols-2">
            <Field label="Payroll month" error={isMonth(month) ? undefined : 'Choose a month.'}>
              <Input
                type="month"
                value={month}
                onChange={(event) => setMonth(event.target.value)}
              />
            </Field>
            <Field label="Scope">
              <Select
                value={scope}
                onChange={(event) => setScope(event.target.value as 'all' | 'one')}
              >
                <option value="all">All active employees</option>
                <option value="one">One employee</option>
              </Select>
            </Field>
            {scope === 'one' && (
              <Field label="Employee">
                <Select value={employeeId} onChange={(event) => setEmployeeId(event.target.value)}>
                  {employees.map((employee) => (
                    <option key={employee.userId} value={employee.userId}>
                      {fullName(employee)}
                    </option>
                  ))}
                </Select>
              </Field>
            )}
            <Field
              label="Bonuses (per payslip)"
              hint="Optional amount, zero or more."
              error={bonusValid ? undefined : MONEY_ERROR}
            >
              <Input
                type="number"
                min="0"
                step="0.01"
                inputMode="decimal"
                value={bonus}
                onChange={(event) => setBonus(event.target.value)}
              />
            </Field>
          </div>
          <p className="mt-4 max-w-2xl rounded-lg bg-brand-50 px-3 py-2 text-sm text-brand-800">
            One payslip per employee per month. An employee whose payslip cannot be issued is
            skipped and does not stop the others.
          </p>
          <div className="mt-6 flex justify-end">
            <Button
              onClick={review}
              loading={checking}
              disabled={!isMonth(month) || !bonusValid || lines.length === 0}
            >
              Next
            </Button>
          </div>
        </Panel>
      )}
      {step === 2 && (
        <Panel flush title="Review the amounts and add bonuses where needed.">
          <DataTable
            caption={`Payslips for ${formatMonth(month)}`}
            rows={lines}
            rowKey={(employee) => employee.userId}
            columns={[
              {
                key: 'employee',
                header: 'Employee',
                mobile: 'primary',
                cell: (employee) => (
                  <PersonCell name={fullName(employee)} subtitle={employee.position} />
                ),
              },
              {
                key: 'basic',
                header: 'Basic salary',
                cell: (employee) =>
                  existing.has(employee.userId)
                    ? '—'
                    : moneyInput(employee, 'basic', 'Basic salary'),
              },
              {
                key: 'bonus',
                header: 'Bonus',
                cell: (employee) =>
                  existing.has(employee.userId) ? '—' : moneyInput(employee, 'bonus', 'Bonus'),
              },
              {
                key: 'deductions',
                header: 'Deductions',
                cell: (employee) =>
                  existing.has(employee.userId)
                    ? '—'
                    : moneyInput(employee, 'deductions', 'Deductions'),
              },
              {
                key: 'net',
                header: 'Net',
                mobile: 'aside',
                cell: (employee) =>
                  existing.has(employee.userId) ? (
                    <Badge tone="warning">Will be skipped</Badge>
                  ) : problemOf(rowOf(employee.userId)) ? (
                    <span className="text-ink-600">—</span>
                  ) : (
                    <Money value={netFor(employee.userId)} strong />
                  ),
              },
            ]}
          />
          {skipped > 0 && (
            <p className="border-t border-ink-100 px-4 py-3 text-sm text-warning">
              {scope === 'one'
                ? 'This employee already has a payslip for this month.'
                : `${skipped} ${skipped === 1 ? 'employee already has' : 'employees already have'} a payslip for this month and will be skipped.`}
            </p>
          )}
          {problems.length > 0 && (
            <p className="border-t border-ink-100 px-4 py-3 text-sm text-danger">
              {`Enter a basic salary for every employee. ${problems.includes(NEGATIVE_NET) ? NEGATIVE_NET : MONEY_ERROR}`}
            </p>
          )}
          <div className="flex justify-between border-t border-ink-100 p-4">
            <Button variant="secondary" onClick={() => setStep(1)}>
              Back
            </Button>
            <Button onClick={() => setStep(3)} disabled={blocked}>
              Next
            </Button>
          </div>
        </Panel>
      )}
      {step === 3 && (
        <Panel
          title="Confirm and issue payslips"
          description={`${included.length} ${included.length === 1 ? 'payslip' : 'payslips'} will be created and each employee notified. The same month cannot be run twice.`}
        >
          <DescriptionList
            items={[
              { label: 'Month', value: formatMonth(month) },
              { label: 'Employees', value: included.length },
              { label: 'Bonuses', value: <Money value={totalBonuses} /> },
              { label: 'Net', value: <Money value={totalNet} /> },
            ]}
          />
          <div className="mt-6 flex justify-between">
            <Button variant="secondary" onClick={() => setStep(2)} disabled={running}>
              Back
            </Button>
            <Button onClick={submit} loading={running}>
              Confirm and issue payslips
            </Button>
          </div>
        </Panel>
      )}
    </>
  );
}
