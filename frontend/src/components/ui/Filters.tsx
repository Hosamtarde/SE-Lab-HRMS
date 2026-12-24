import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Search, X } from 'lucide-react';
import { cn } from '../../lib/cn';

interface SearchInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  className?: string;
}

export function SearchInput({ value, onChange, placeholder, className }: SearchInputProps) {
  const [draft, setDraft] = useState(value);
  const [synced, setSynced] = useState(value);
  const timer = useRef<number | undefined>(undefined);

  if (value !== synced) {
    setSynced(value);
    setDraft(value);
  }

  useEffect(() => () => window.clearTimeout(timer.current), []);

  function update(next: string, immediate = false) {
    setDraft(next);
    window.clearTimeout(timer.current);
    if (immediate) {
      onChange(next);
    } else {
      timer.current = window.setTimeout(() => onChange(next), 250);
    }
  }

  return (
    <div className={cn('relative col-span-2', className)}>
      <Search
        className="pointer-events-none absolute inset-y-0 left-3 my-auto size-4 text-ink-500"
        strokeWidth={1.75}
        aria-hidden="true"
      />
      <input
        type="search"
        value={draft}
        onChange={(event) => update(event.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        className="h-10 w-full rounded-control border border-ink-200 bg-white pr-8 pl-9 text-base shadow-sm placeholder:text-ink-500 hover:border-ink-300 focus:border-brand-500 focus:outline-none focus:ring-3 focus:ring-brand-100 [&::-webkit-search-cancel-button]:hidden"
      />
      {draft && (
        <button
          type="button"
          onClick={() => update('', true)}
          className="absolute inset-y-0 right-2 my-auto grid size-6 place-items-center rounded text-ink-500 hover:text-ink-800"
          aria-label="Clear search"
        >
          <X className="size-3.5" strokeWidth={2} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

export function FilterBar({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        'grid grid-cols-2 gap-2 border-b border-ink-100 p-3 sm:flex sm:flex-wrap sm:items-center sm:p-4',
        className,
      )}
    >
      {children}
    </div>
  );
}
