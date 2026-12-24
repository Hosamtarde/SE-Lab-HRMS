import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';
import { cn } from '../../lib/cn';
import { useMediaQuery } from '../../hooks/useMediaQuery';

const rowPlain = 'even:bg-ink-600/[0.035] hover:bg-brand-600/[0.08] hover:even:bg-brand-600/[0.08]';

export interface Column<T> {
  key: string;
  header: ReactNode;
  cell: (row: T) => ReactNode;
  className?: string;
  align?: 'start' | 'end';
  mobile?: 'primary' | 'meta' | 'hidden' | 'aside' | 'footer';
  sort?: (a: T, b: T) => number;
}

export interface SortState {
  key: string;
  dir: 'asc' | 'desc';
}

interface DataTableProps<T> {
  columns: Column<T>[];
  rows: T[];
  rowKey: (row: T) => string | number;
  caption: string;
  rowHref?: (row: T) => string;
  rowLabel?: (row: T) => string;
  sort?: SortState | null;
  onSort?: (key: string) => void;
}

const alignClass = { start: 'text-left', end: 'text-right' };

export function DataTable<T>({
  columns,
  rows,
  rowKey,
  caption,
  rowHref,
  rowLabel,
  sort,
  onSort,
}: DataTableProps<T>) {
  const wide = useMediaQuery('(min-width: 768px)');
  const primary = columns.find((column) => column.mobile === 'primary') ?? columns[0];

  if (!wide) {
    const aside = columns.find((column) => column.mobile === 'aside');
    const footer = columns.find((column) => column.mobile === 'footer');
    const meta = columns.filter(
      (column) =>
        column !== primary && column !== aside && column !== footer && column.mobile !== 'hidden',
    );
    return (
      <ul className="divide-y divide-ink-100" aria-label={caption}>
        {rows.map((row) => {
          const href = rowHref?.(row);
          const body = (
            <>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">{primary.cell(row)}</div>
                {aside && <div className="shrink-0">{aside.cell(row)}</div>}
              </div>
              {meta.length > 0 && (
                <dl className="mt-2.5 grid grid-cols-2 gap-x-4 gap-y-2">
                  {meta.map((column) => (
                    <div key={column.key} className="min-w-0">
                      <dt className="text-xs text-ink-600">{column.header}</dt>
                      <dd className="mt-0.5 break-words text-sm text-ink-800">
                        {column.cell(row)}
                      </dd>
                    </div>
                  ))}
                </dl>
              )}
              {footer && <div className="mt-3">{footer.cell(row)}</div>}
            </>
          );
          return (
            <li key={rowKey(row)} className={rowPlain}>
              {href ? (
                <Link
                  to={href}
                  aria-label={rowLabel?.(row)}
                  className="block px-4 py-3.5 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand-600 active:bg-ink-50"
                >
                  {body}
                </Link>
              ) : (
                <div className="px-4 py-3.5">{body}</div>
              )}
            </li>
          );
        })}
      </ul>
    );
  }

  return (
    <div className="scrollbar-thin relative overflow-x-auto">
      <table className="w-full border-collapse text-base">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-b border-ink-200">
            {columns.map((column) => (
              <th
                key={column.key}
                scope="col"
                aria-sort={
                  sort?.key === column.key
                    ? sort.dir === 'asc'
                      ? 'ascending'
                      : 'descending'
                    : undefined
                }
                className={cn(
                  'whitespace-nowrap bg-brand-50/70 px-5 py-3.5 text-[13px] font-semibold text-ink-600 shadow-[inset_0_-1px_0_var(--color-ink-200)]',
                  alignClass[column.align ?? 'start'],
                  column.className,
                )}
              >
                {column.sort && onSort ? (
                  <button
                    type="button"
                    onClick={() => onSort(column.key)}
                    className="inline-flex items-center gap-1 rounded hover:text-ink-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
                  >
                    {column.header}
                    {sort?.key === column.key ? (
                      sort.dir === 'asc' ? (
                        <ArrowUp className="size-3.5" aria-hidden />
                      ) : (
                        <ArrowDown className="size-3.5" aria-hidden />
                      )
                    ) : (
                      <ArrowUpDown className="size-3.5 opacity-40" aria-hidden />
                    )}
                  </button>
                ) : (
                  column.header
                )}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-ink-100">
          {rows.map((row) => {
            const href = rowHref?.(row);
            return (
              <tr key={rowKey(row)} className={cn('group relative transition-colors', rowPlain)}>
                {columns.map((column, index) => {
                  const Cell = column === primary ? 'th' : 'td';
                  return (
                    <Cell
                      key={column.key}
                      scope={column === primary ? 'row' : undefined}
                      className={cn(
                        'px-5 py-4 align-middle font-normal text-ink-800',
                        alignClass[column.align ?? 'start'],
                        index === 0 &&
                          href &&
                          'group-hover:shadow-[inset_3px_0_0_var(--color-brand-600)]',
                        column.className,
                      )}
                    >
                      {href && column === primary ? (
                        <Link
                          to={href}
                          aria-label={rowLabel?.(row)}
                          className="outline-none after:absolute after:inset-0 after:content-[''] focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-brand-600"
                        >
                          {column.cell(row)}
                        </Link>
                      ) : href ? (
                        <div className="relative z-[1] w-fit max-w-full [&:not(:has(a,button,input))]:pointer-events-none">
                          {column.cell(row)}
                        </div>
                      ) : (
                        column.cell(row)
                      )}
                    </Cell>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
