import type { ReactNode } from 'react';
import { cn } from '../../lib/cn';

interface PanelProps {
  title?: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  footer?: ReactNode;
  flush?: boolean;
  className?: string;
  bodyClassName?: string;
  id?: string;
  children?: ReactNode;
}

export interface DescriptionItem {
  label: string;
  value: ReactNode;
}

export function DescriptionList({
  items,
  className,
}: {
  items: DescriptionItem[];
  className?: string;
}) {
  return (
    <dl className={cn('grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2', className)}>
      {items.map((item) => (
        <div key={item.label} className="min-w-0">
          <dt className="text-sm text-ink-600">{item.label}</dt>
          <dd className="mt-0.5 break-words text-base text-ink-900">{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Panel({
  title,
  description,
  actions,
  footer,
  flush,
  className,
  bodyClassName,
  id,
  children,
}: PanelProps) {
  return (
    <section
      id={id}
      className={cn('rounded-surface border border-ink-200/80 bg-white shadow-card', className)}
    >
      {(title || actions) && (
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-ink-100 px-5 py-4">
          <div className="min-w-0">
            {title && <h2 className="text-md font-semibold text-ink-900">{title}</h2>}
            {description && <p className="mt-0.5 text-sm text-ink-600">{description}</p>}
          </div>
          {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
        </header>
      )}
      <div className={cn(!flush && 'p-5', bodyClassName)}>{children}</div>
      {footer && <footer className="border-t border-ink-100 px-5 py-3.5">{footer}</footer>}
    </section>
  );
}
