import { useState, type ReactNode } from 'react';
import type { PaymentStatus } from '../../api/payroll';
import { formatMoney } from '../../lib/money';
import {
  Badge,
  DataTable,
  EmptyState,
  ErrorState,
  FilterBar,
  Pagination,
  Panel,
  SkeletonRows,
  type Column,
  type SortState,
} from '../ui';
import type { LucideIcon } from 'lucide-react';

export function Money({ value, strong }: { value: number; strong?: boolean }) {
  return (
    <span className={strong ? 'tabular font-semibold text-ink-900' : 'tabular'}>
      {formatMoney(value)}
    </span>
  );
}

export function StatusBadge({ status }: { status: PaymentStatus }) {
  return (
    <Badge tone={status === 'Paid' ? 'success' : 'warning'} dot>
      {status}
    </Badge>
  );
}

interface PayrollListProps<T> {
  caption: string;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  errorTitle: string;
  rows: T[];
  columns: Column<T>[];
  rowKey: (row: T) => string | number;
  rowHref: (row: T) => string;
  rowLabel: (row: T) => string;
  empty: { icon: LucideIcon; title: string; description?: string; action?: ReactNode };
  filters?: ReactNode;
  initialSort: SortState;
  noun: [string, string];
}

const PAGE_SIZE = 10;

export function PayrollList<T>({
  caption,
  loading,
  error,
  onRetry,
  errorTitle,
  rows,
  columns,
  rowKey,
  rowHref,
  rowLabel,
  empty,
  filters,
  initialSort,
  noun,
}: PayrollListProps<T>) {
  const [sort, setSort] = useState<SortState | null>(initialSort);
  const [page, setPage] = useState(1);
  const sorter = columns.find((column) => column.key === sort?.key)?.sort;
  const sorted =
    sort && sorter
      ? rows.slice().sort((a, b) => (sort.dir === 'asc' ? sorter(a, b) : sorter(b, a)))
      : rows;
  const current = Math.min(page, Math.max(1, Math.ceil(sorted.length / PAGE_SIZE)));
  const toggleSort = (key: string) =>
    setSort((old) =>
      old?.key === key ? (old.dir === 'asc' ? { key, dir: 'desc' } : null) : { key, dir: 'asc' },
    );

  let content;
  if (loading) {
    content = <SkeletonRows rows={4} />;
  } else if (error) {
    content = <ErrorState title={errorTitle} description={error} onRetry={onRetry} />;
  } else if (rows.length === 0) {
    content = <EmptyState {...empty} />;
  } else {
    content = (
      <>
        <DataTable
          caption={caption}
          columns={columns}
          rows={sorted.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE)}
          rowKey={rowKey}
          rowHref={rowHref}
          rowLabel={rowLabel}
          sort={sort}
          onSort={toggleSort}
        />
        <Pagination
          page={current}
          limit={PAGE_SIZE}
          total={sorted.length}
          onChange={setPage}
          noun={noun}
        />
      </>
    );
  }
  return (
    <Panel flush>
      {filters && <FilterBar>{filters}</FilterBar>}
      {content}
    </Panel>
  );
}
