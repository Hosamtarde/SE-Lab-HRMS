import { cn } from '../../lib/cn';

interface Segment {
  label: string;
  value: number;
  className: string;
}

export function SegmentedBar({ segments, label }: { segments: Segment[]; label: string }) {
  const total = segments.reduce((sum, item) => sum + item.value, 0) || 1;
  return (
    <div>
      <div
        className="flex h-3 gap-0.5 overflow-hidden rounded-full bg-ink-100"
        role="img"
        aria-label={`${label}: ${segments.map((item) => `${item.label} ${item.value}`).join(', ')}`}
      >
        {segments
          .filter((item) => item.value > 0)
          .map((item) => (
            <div
              key={item.label}
              className={cn('h-full transition-[width] duration-500', item.className)}
              style={{ width: `${(item.value / total) * 100}%` }}
            />
          ))}
      </div>
      <ul className="mt-4 flex flex-wrap gap-2">
        {segments.map((item) => (
          <li
            key={item.label}
            className="inline-flex items-center gap-1.5 rounded-full bg-ink-50 px-2.5 py-1 text-sm text-ink-700"
          >
            <span className={cn('size-2 rounded-full', item.className)} aria-hidden="true" />
            {item.label}
            <span className="tabular font-semibold text-ink-900">{item.value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function RankedBars({ items }: { items: { label: string; value: number }[] }) {
  const top = Math.max(1, ...items.map((item) => item.value));
  return (
    <ul className="flex flex-col gap-3">
      {items.map((item) => (
        <li key={item.label}>
          <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
            <span className="truncate text-ink-800">{item.label}</span>
            <span className="tabular shrink-0 font-medium text-ink-900">{item.value}</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-ink-100" aria-hidden="true">
            <div
              className="h-full rounded-full bg-brand-600 transition-[width] duration-500"
              style={{ width: `${(item.value / top) * 100}%` }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}
