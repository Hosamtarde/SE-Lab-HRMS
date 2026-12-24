import type { TextareaHTMLAttributes } from 'react';
import { cn } from '../../lib/cn';
import { controlClasses } from './control';

export function Textarea({ className, rows = 4, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const invalid = rest['aria-invalid'] === true || rest['aria-invalid'] === 'true';
  return (
    <textarea
      rows={rows}
      className={controlClasses(invalid, cn('h-auto resize-y px-3 py-2', className))}
      {...rest}
    />
  );
}
