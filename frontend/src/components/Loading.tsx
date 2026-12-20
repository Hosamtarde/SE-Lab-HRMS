import { Spinner } from './ui';

export function Loading() {
  return (
    <div className="flex items-center gap-2 text-sm text-ink-600" role="status">
      <Spinner className="text-brand-700" />
      Loading...
    </div>
  );
}
