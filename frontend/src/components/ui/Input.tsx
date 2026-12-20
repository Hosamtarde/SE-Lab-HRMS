import type { InputHTMLAttributes, ReactNode } from 'react';
import { cn } from '../../lib/cn';
import { controlClasses } from './control';

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  // Optional icon shown inside the field before the text.
  leading?: ReactNode;
}

export function Input({ leading, className, ...rest }: InputProps) {
  const invalid = rest['aria-invalid'] === true || rest['aria-invalid'] === 'true';
  if (!leading) {
    return <input className={controlClasses(invalid, cn('px-3', className))} {...rest} />;
  }
  return (
    <div className="relative">
      <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-ink-500">
        {leading}
      </span>
      <input className={controlClasses(invalid, cn('pl-9 pr-3', className))} {...rest} />
    </div>
  );
}
