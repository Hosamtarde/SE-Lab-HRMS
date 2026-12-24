import { useMemo, useState } from 'react';
import { Banknote } from 'lucide-react';
import type { Department } from '../api/employees';
import type { Payslip, PayrollRun } from '../api/payroll';
import { useAuth } from '../auth/useAuth';
import { PageHeader } from '../components/layout/PageHeader';
import {
  amountColumn,
  employeeColumn,
  monthColumn,
  netColumn,
  payslipHref,
  statusColumn,
  tabsFor,
} from '../components/payroll/payrollColumns';
import { PayrollList } from '../components/payroll/PayrollParts';
import { SearchInput, Select } from '../components/ui';
import { useApi } from '../hooks/useApi';
import { formatMonth } from '../lib/money';

export function AllPayslipsPage() {
  const { user } = useAuth();
  const [month, setMonth] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [query, setQuery] = useState('');
  const search = new URLSearchParams();
  if (month) {
    search.set('month', month);
  }
  if (departmentId) {
    search.set('departmentId', departmentId);
  }
  const filter = search.toString();
  const payslips = useApi<Payslip[]>(filter ? `/payroll?${filter}` : '/payroll');
  const runs = useApi<PayrollRun[]>('/payroll/runs');
  const departments = useApi<Department[]>('/departments');
  const rows = useMemo(() => {
    const words = query.trim().toLowerCase();
    return (payslips.data ?? []).filter((row) => row.employeeName.toLowerCase().includes(words));
  }, [payslips.data, query]);

  return (
    <>
      <PageHeader title="Payroll" tabs={tabsFor(user?.role)} />
      <PayrollList
        caption="All payslips"
        loading={payslips.loading}
        error={payslips.error}
        onRetry={payslips.reload}
        errorTitle="Could not load the payslips"
        rows={rows}
        rowKey={(row) => row.payrollId}
        rowHref={payslipHref}
        rowLabel={(row) => `${row.employeeName}, ${formatMonth(row.salaryMonth)}`}
        empty={{ icon: Banknote, title: 'No payslips' }}
        initialSort={{ key: 'month', dir: 'desc' }}
        noun={['payslip', 'payslips']}
        filters={
          <>
            <SearchInput
              value={query}
              onChange={setQuery}
              placeholder="Search employees"
              className="sm:max-w-xs sm:flex-1"
            />
            <Select
              aria-label="Month"
              value={month}
              onChange={(event) => setMonth(event.target.value)}
            >
              <option value="">All months</option>
              {(runs.data ?? []).map((run) => (
                <option key={run.salaryMonth} value={run.salaryMonth}>
                  {formatMonth(run.salaryMonth)}
                </option>
              ))}
            </Select>
            <Select
              aria-label="Department"
              value={departmentId}
              onChange={(event) => setDepartmentId(event.target.value)}
            >
              <option value="">All departments</option>
              {(departments.data ?? []).map((department) => (
                <option key={department.departmentId} value={department.departmentId}>
                  {department.departmentName}
                </option>
              ))}
            </Select>
          </>
        }
        columns={[
          employeeColumn,
          monthColumn(),
          amountColumn('basicSalary', 'Basic'),
          amountColumn('deductions', 'Deductions'),
          statusColumn,
          netColumn,
        ]}
      />
    </>
  );
}
