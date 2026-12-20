import type { SelectHTMLAttributes } from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '../../lib/cn';
import { controlClasses } from './control';

// A native select with the same look as Input; pass <option> elements as children.
export function Select({ className, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  const invalid = rest['aria-invalid'] === true || rest['aria-invalid'] === 'true';
  return (
    <div className="relative">
      <select
        className={controlClasses(invalid, cn('appearance-none pl-3 pr-9', className))}
        {...rest}
      >
        {children}
      </select>
      <ChevronDown
        className="pointer-events-none absolute inset-y-0 right-3 my-auto size-4 text-ink-500"
        strokeWidth={1.75}
        aria-hidden="true"
      />
    </div>
  );
}
