import { useState } from 'react';
import { Banknote } from 'lucide-react';
import type { Payslip } from '../api/payroll';
import { useAuth } from '../auth/useAuth';
import { PageHeader } from '../components/layout/PageHeader';
import {
  amountColumn,
  monthColumn,
  netColumn,
  payslipHref,
  statusColumn,
  tabsFor,
} from '../components/payroll/payrollColumns';
import { PayrollList } from '../components/payroll/PayrollParts';
import { StatCard, StatCardSkeleton } from '../components/ui';
import { useApi } from '../hooks/useApi';
import { formatMonth, sumMoney } from '../lib/money';

export function MyPayslipsPage() {
  const { user } = useAuth();
  const payslips = useApi<Payslip[]>('/payroll/me');
  const rows = payslips.data ?? [];
  const latest = rows[0];
  const [year] = useState(() => String(new Date().getFullYear()));
  const netThisYear = sumMoney(
    rows.filter((row) => row.salaryMonth.startsWith(year)).map((row) => row.netSalary),
  );
  const tabs = tabsFor(user?.role);

  return (
    <>
      <PageHeader title={tabs ? 'Payroll' : 'My payslips'} tabs={tabs} />
      {payslips.loading && (
        <div className="mb-6 grid gap-3 sm:grid-cols-2">
          <StatCardSkeleton />
          <StatCardSkeleton />
        </div>
      )}
      {latest && (
        <div className="mb-6 grid gap-3 sm:grid-cols-2">
          <StatCard
            label={`Latest payslip · ${formatMonth(latest.salaryMonth)}`}
            value={Math.round(latest.netSalary)}
            to={payslipHref(latest)}
          />
          <StatCard label="Net this year" value={Math.round(netThisYear)} />
        </div>
      )}
      <PayrollList
        caption="My payslips"
        loading={payslips.loading}
        error={payslips.error}
        onRetry={payslips.reload}
        errorTitle="Could not load your payslips"
        rows={rows}
        rowKey={(row) => row.payrollId}
        rowHref={payslipHref}
        rowLabel={(row) => formatMonth(row.salaryMonth)}
        empty={{ icon: Banknote, title: 'No payslips yet' }}
        initialSort={{ key: 'month', dir: 'desc' }}
        noun={['payslip', 'payslips']}
        columns={[
          monthColumn(true),
          amountColumn('basicSalary', 'Basic'),
          amountColumn('bonuses', 'Bonuses'),
          amountColumn('deductions', 'Deductions'),
          statusColumn,
          netColumn,
        ]}
      />
    </>
  );
}
