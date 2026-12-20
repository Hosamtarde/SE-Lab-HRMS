import { cn } from '../../lib/cn';

// Shared look of Input and Select.
export function controlClasses(invalid: boolean, className?: string): string {
  return cn(
    'h-10 w-full rounded-control border bg-white text-base text-ink-900 shadow-sm transition-colors placeholder:text-ink-500 hover:border-ink-300 focus:outline-none focus:ring-3 disabled:cursor-not-allowed disabled:bg-ink-50 disabled:text-ink-500',
    invalid
      ? 'border-danger hover:border-danger focus:border-danger focus:ring-danger-border'
      : 'border-ink-300 focus:border-brand-600 focus:ring-brand-200',
    className,
  );
}
