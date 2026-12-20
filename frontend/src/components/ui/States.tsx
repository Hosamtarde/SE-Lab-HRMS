import type { ReactNode } from 'react';
import { CircleAlert, RotateCcw, type LucideIcon } from 'lucide-react';
import { cn } from '../../lib/cn';
import { Button } from './Button';

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
}

// Shown when a list or page has nothing to display yet.
export function EmptyState({ icon: Icon, title, description, action, className }: EmptyStateProps) {
  return (
    <div className={cn('flex flex-col items-center px-6 py-12 text-center', className)}>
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
  // Shows a "Try again" button.
  onRetry?: () => void;
  action?: ReactNode;
  className?: string;
}

// Shown in place of content that could not be loaded or opened.
export function ErrorState({ title, description, onRetry, action, className }: ErrorStateProps) {
  return (
    <div
      role="alert"
      className={cn('flex flex-col items-center px-6 py-12 text-center', className)}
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
