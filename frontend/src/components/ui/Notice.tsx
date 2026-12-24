import { CircleCheck } from 'lucide-react';

export function Notice({ message }: { message: string }) {
  return (
    <div
      className="flex animate-rise items-start gap-2.5 rounded-surface border border-success-border bg-success-bg px-4 py-3 text-sm text-success"
      role="status"
    >
      <CircleCheck className="mt-0.5 size-4 shrink-0" strokeWidth={2} aria-hidden="true" />
      <span>{message}</span>
    </div>
  );
}
