import type { InputHTMLAttributes, ReactNode } from 'react';
import { cn } from '../../lib/cn';
import { controlClasses } from './control';

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  // Optional icon shown inside the field before the text.
  leading?: ReactNode;
  // Optional control shown inside the field after the text (for example a show/hide button).
  trailing?: ReactNode;
}

export function Input({ leading, trailing, className, ...rest }: InputProps) {
  const invalid = rest['aria-invalid'] === true || rest['aria-invalid'] === 'true';
  if (!leading && !trailing) {
    return <input className={controlClasses(invalid, cn('px-3', className))} {...rest} />;
  }
  return (
    <div className="relative">
      {leading && (
        <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-ink-500">
          {leading}
        </span>
      )}
      <input
        className={controlClasses(
          invalid,
          cn(leading ? 'pl-9' : 'pl-3', trailing ? 'pr-10' : 'pr-3', className),
        )}
        {...rest}
      />
      {trailing && (
        <span className="absolute inset-y-0 right-0 flex items-center pr-1.5">{trailing}</span>
      )}
    </div>
  );
}
