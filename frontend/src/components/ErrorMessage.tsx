import { CircleAlert } from 'lucide-react';

// Inline error inside a form or panel. For a whole page or panel that
// failed, use ErrorState from components/ui.
export function ErrorMessage({ message }: { message: string }) {
  return (
    <div
      className="flex items-start gap-2.5 rounded-control border border-danger-border bg-danger-bg px-4 py-3 text-sm text-danger"
      role="alert"
    >
      <CircleAlert className="mt-0.5 size-4 shrink-0" strokeWidth={2} aria-hidden="true" />
      <span>{message}</span>
    </div>
  );
}
