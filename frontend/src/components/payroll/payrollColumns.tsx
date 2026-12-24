import type { Role } from '../../auth/AuthContext';
import type { Payslip } from '../../api/payroll';
import { formatMonth } from '../../lib/money';
import type { SectionTab } from '../layout/SectionTabs';
import { PersonCell, type Column } from '../ui';
import { Money, StatusBadge } from './PayrollParts';

export const PAYROLL_TABS: SectionTab[] = [
  { label: 'Payroll runs', to: '/payroll' },
  { label: 'Payslips', to: '/payroll/payslips' },
  { label: 'My payslips', to: '/payroll/me' },
];

export const tabsFor = (role: Role | undefined) => (role === 'HR Admin' ? PAYROLL_TABS : undefined);

export const payslipHref = (payslip: Payslip) => `/payroll/payslips/${payslip.payrollId}`;

export const employeeColumn: Column<Payslip> = {
  key: 'employee',
  header: 'Employee',
  mobile: 'primary',
  sort: (a, b) => a.employeeName.localeCompare(b.employeeName),
  cell: (row) => <PersonCell name={row.employeeName} subtitle={row.position} />,
};

export const monthColumn = (primary = false): Column<Payslip> => ({
  key: 'month',
  header: 'Month',
  mobile: primary ? 'primary' : undefined,
  sort: (a, b) => a.salaryMonth.localeCompare(b.salaryMonth),
  cell: (row) =>
    primary ? (
      <span className="font-medium text-ink-900">{formatMonth(row.salaryMonth)}</span>
    ) : (
      formatMonth(row.salaryMonth)
    ),
});

export const amountColumn = (
  key: 'basicSalary' | 'bonuses' | 'deductions',
  header: string,
): Column<Payslip> => ({
  key,
  header,
  mobile: 'hidden',
  cell: (row) => <Money value={row[key]} />,
});

export const netColumn: Column<Payslip> = {
  key: 'net',
  header: 'Net',
  mobile: 'aside',
  sort: (a, b) => a.netSalary - b.netSalary,
  cell: (row) => <Money value={row.netSalary} strong />,
};

export const statusColumn: Column<Payslip> = {
  key: 'status',
  header: 'Status',
  cell: (row) => <StatusBadge status={row.paymentStatus} />,
};
