import { useMemo, useState } from 'react';
import { useLocation, useParams } from 'react-router-dom';
import { Banknote, FileX2 } from 'lucide-react';
import type { Payslip } from '../api/payroll';
import { PageHeader } from '../components/layout/PageHeader';
import {
  amountColumn,
  employeeColumn,
  netColumn,
  payslipHref,
  statusColumn,
} from '../components/payroll/payrollColumns';
import { PayrollList } from '../components/payroll/PayrollParts';
import { ButtonLink, EmptyState, Notice, Panel, SearchInput } from '../components/ui';
import { useApi } from '../hooks/useApi';
import { formatMoney, formatMonth, isMonth, sumMoney } from '../lib/money';

export function PayrollRunDetailPage() {
  const month = useParams().month ?? '';
  if (!isMonth(month)) {
    return <RunNotFound />;
  }
  return <RunDetail key={month} month={month} />;
}

function RunNotFound() {
  return (
    <Panel>
      <EmptyState
        icon={FileX2}
        title="No payslips for this month"
        action={
          <ButtonLink to="/payroll" variant="secondary">
            All runs
          </ButtonLink>
        }
      />
    </Panel>
  );
}

function RunDetail({ month }: { month: string }) {
  const notice = (useLocation().state as { notice?: string } | null)?.notice;
  const payslips = useApi<Payslip[]>(`/payroll?month=${month}`);
  const [query, setQuery] = useState('');
  const all = useMemo(() => payslips.data ?? [], [payslips.data]);
  const rows = useMemo(() => {
    const words = query.trim().toLowerCase();
    return all
      .filter((row) => row.employeeName.toLowerCase().includes(words))
      .sort((a, b) => a.employeeName.localeCompare(b.employeeName));
  }, [all, query]);

  if (payslips.data && all.length === 0) {
    return <RunNotFound />;
  }

  const net = sumMoney(all.map((row) => row.netSalary));
  return (
    <>
      <PageHeader
        title={`Payroll for ${formatMonth(month)}`}
        description={
          payslips.data ? `Employees: ${all.length} · Net: ${formatMoney(net)}` : undefined
        }
        actions={
          <ButtonLink to="/payroll" variant="secondary">
            All runs
          </ButtonLink>
        }
      />
      {notice && (
        <div className="mb-6">
          <Notice message={notice} />
        </div>
      )}
      <PayrollList
        caption={`Payroll for ${formatMonth(month)}`}
        loading={payslips.loading}
        error={payslips.error}
        onRetry={payslips.reload}
        errorTitle="Could not load the payslips"
        rows={rows}
        rowKey={(row) => row.payrollId}
        rowHref={payslipHref}
        rowLabel={(row) => row.employeeName}
        empty={{ icon: Banknote, title: 'No payslips' }}
        initialSort={{ key: 'employee', dir: 'asc' }}
        noun={['payslip', 'payslips']}
        filters={
          <SearchInput
            value={query}
            onChange={setQuery}
            placeholder="Search employees"
            className="sm:max-w-xs sm:flex-1"
          />
        }
        columns={[
          employeeColumn,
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
