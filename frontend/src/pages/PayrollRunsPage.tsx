import { Banknote, Plus } from 'lucide-react';
import type { PayrollRun } from '../api/payroll';
import { useAuth } from '../auth/useAuth';
import { PageHeader } from '../components/layout/PageHeader';
import { tabsFor } from '../components/payroll/payrollColumns';
import { Money, PayrollList } from '../components/payroll/PayrollParts';
import { ButtonLink, StatCard, StatCardSkeleton } from '../components/ui';
import { useApi } from '../hooks/useApi';
import { formatMonth } from '../lib/money';

const runHref = (run: PayrollRun) => `/payroll/runs/${run.salaryMonth}`;

export function PayrollRunsPage() {
  const { user } = useAuth();
  const runs = useApi<PayrollRun[]>('/payroll/runs');
  const rows = runs.data ?? [];
  const latest = rows[0];
  const runLink = (
    <ButtonLink to="/payroll/run" icon={Plus}>
      Run payroll
    </ButtonLink>
  );

  return (
    <>
      <PageHeader title="Payroll" actions={runLink} tabs={tabsFor(user?.role)} />
      {runs.loading && (
        <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[0, 1, 2, 3].map((index) => (
            <StatCardSkeleton key={index} />
          ))}
        </div>
      )}
      {latest && (
        <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard label="Latest run net" value={Math.round(latest.netSalary)} />
          <StatCard label="Employees in latest run" value={latest.employees} />
          <StatCard
            label="Average net per employee"
            value={Math.round(latest.netSalary / Math.max(1, latest.employees))}
          />
          <StatCard label="Runs" value={rows.length} />
        </div>
      )}
      <PayrollList
        caption="Payroll runs"
        loading={runs.loading}
        error={runs.error}
        onRetry={runs.reload}
        errorTitle="Could not load the payroll runs"
        rows={rows}
        rowKey={(run) => run.salaryMonth}
        rowHref={runHref}
        rowLabel={(run) => formatMonth(run.salaryMonth)}
        empty={{ icon: Banknote, title: 'No payroll runs yet', action: runLink }}
        initialSort={{ key: 'month', dir: 'desc' }}
        noun={['payroll run', 'payroll runs']}
        columns={[
          {
            key: 'month',
            header: 'Month',
            mobile: 'primary',
            sort: (a, b) => a.salaryMonth.localeCompare(b.salaryMonth),
            cell: (run) => (
              <span className="font-medium text-ink-900">{formatMonth(run.salaryMonth)}</span>
            ),
          },
          {
            key: 'employees',
            header: 'Employees',
            cell: (run) => <span className="tabular">{run.employees}</span>,
          },
          {
            key: 'paid',
            header: 'Paid',
            cell: (run) => <span className="tabular">{`${run.paid} of ${run.employees}`}</span>,
          },
          {
            key: 'basic',
            header: 'Basic',
            mobile: 'hidden',
            cell: (run) => <Money value={run.basicSalary} />,
          },
          {
            key: 'bonuses',
            header: 'Bonuses',
            mobile: 'hidden',
            cell: (run) => <Money value={run.bonuses} />,
          },
          {
            key: 'deductions',
            header: 'Deductions',
            mobile: 'hidden',
            cell: (run) => <Money value={run.deductions} />,
          },
          {
            key: 'net',
            header: 'Net',
            mobile: 'aside',
            sort: (a, b) => a.netSalary - b.netSalary,
            cell: (run) => <Money value={run.netSalary} strong />,
          },
        ]}
      />
    </>
  );
}
