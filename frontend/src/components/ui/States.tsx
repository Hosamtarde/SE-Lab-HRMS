import type { ReactNode } from 'react';
import { CircleAlert, RotateCcw, type LucideIcon } from 'lucide-react';
import { cn } from '../../lib/cn';
import { Button } from './Button';

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('animate-shimmer rounded-control bg-ink-100', className)} aria-hidden="true" />;
}

export function SkeletonRows({ rows = 4, className }: { rows?: number; className?: string }) {
  return (
    <div className={cn('divide-y divide-ink-100', className)} role="status">
      <span className="sr-only">Loading...</span>
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="flex items-center gap-4 px-5 py-3.5">
          <Skeleton className="size-8 rounded-full" />
          <div className="flex flex-1 flex-col gap-2">
            <Skeleton className="h-3.5 w-1/3" />
            <Skeleton className="h-3 w-1/5" />
          </div>
          <Skeleton className="hidden h-6 w-20 rounded-full sm:block" />
          <Skeleton className="hidden h-3.5 w-24 md:block" />
        </div>
      ))}
    </div>
  );
}

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  compact?: boolean;
  className?: string;
}

export function EmptyState({ icon: Icon, title, description, action, compact, className }: EmptyStateProps) {
  return (
    <div
      className={cn(
        'flex flex-col items-center text-center',
        compact ? 'px-4 py-8' : 'px-6 py-12',
        className,
      )}
    >
      <span
        className="grid size-12 place-items-center rounded-control bg-ink-100 text-ink-600"
        aria-hidden="true"
      >
        <Icon className="size-6" strokeWidth={1.5} />
      </span>
      <h2 className="mt-4 text-md font-semibold text-ink-900">{title}</h2>
      {description && <p className="mt-1 max-w-sm text-base text-ink-600">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

interface ErrorStateProps {
  title: string;
  description?: ReactNode;
  onRetry?: () => void;
  action?: ReactNode;
  compact?: boolean;
  className?: string;
}

export function ErrorState({ title, description, onRetry, action, compact, className }: ErrorStateProps) {
  return (
    <div
      role="alert"
      className={cn(
        'flex flex-col items-center text-center',
        compact ? 'px-4 py-8' : 'px-6 py-14',
        className,
      )}
    >
      <span
        className="grid size-12 place-items-center rounded-full bg-danger-bg text-danger"
        aria-hidden="true"
      >
        <CircleAlert className="size-6" strokeWidth={1.5} />
      </span>
      <h2 className="mt-4 text-md font-semibold text-ink-900">{title}</h2>
      {description && <p className="mt-1 max-w-sm text-base text-ink-600">{description}</p>}
      {(onRetry || action) && (
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          {onRetry && (
            <Button variant="secondary" icon={RotateCcw} onClick={onRetry}>
              Try again
            </Button>
          )}
          {action}
        </div>
      )}
    </div>
  );
}
