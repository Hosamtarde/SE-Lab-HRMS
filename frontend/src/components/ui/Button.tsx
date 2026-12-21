import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Link, type LinkProps } from 'react-router-dom';
import type { LucideIcon } from 'lucide-react';
import { cn } from '../../lib/cn';
import { Spinner } from './Spinner';

export type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'dangerOutline';
export type ButtonSize = 'sm' | 'md' | 'lg';

const variants: Record<ButtonVariant, string> = {
  primary:
    'bg-brand-700 text-white shadow-sm hover:bg-brand-800 active:bg-brand-900 disabled:bg-brand-300 disabled:text-brand-950 disabled:shadow-none',
  secondary:
    'border border-ink-200 bg-white text-ink-800 shadow-sm hover:border-ink-300 hover:bg-ink-50 active:bg-ink-100 disabled:text-ink-500',
  danger:
    'bg-danger text-white shadow-sm hover:bg-danger-hover active:bg-danger-hover disabled:opacity-60 disabled:shadow-none',
  dangerOutline:
    'border border-danger-border bg-white text-danger hover:bg-danger-bg active:bg-danger-bg disabled:opacity-60',
};

const sizes: Record<ButtonSize, string> = {
  sm: 'h-9 gap-1.5 px-3.5 text-sm',
  md: 'h-10 gap-2 px-4 text-base',
  lg: 'h-11 gap-2 px-5 text-md',
};

const iconSizes: Record<ButtonSize, string> = { sm: 'size-4', md: 'size-[18px]', lg: 'size-5' };

function buttonClasses(variant: ButtonVariant, size: ButtonSize, className?: string) {
  return cn(
    'inline-flex shrink-0 select-none items-center justify-center whitespace-nowrap rounded-control font-medium transition-colors duration-150 disabled:cursor-not-allowed',
    variants[variant],
    sizes[size],
    className,
  );
}

interface ContentProps {
  icon?: LucideIcon;
  size: ButtonSize;
  loading?: boolean;
  children?: ReactNode;
}

function Content({ icon: Icon, size, loading, children }: ContentProps) {
  return (
    <>
      {loading ? (
        <Spinner className={iconSizes[size]} />
      ) : (
        Icon && <Icon className={iconSizes[size]} strokeWidth={1.75} aria-hidden="true" />
      )}
      {children}
    </>
  );
}

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: LucideIcon;
  // Shows a spinner in place of the icon and disables the button.
  loading?: boolean;
}

export function Button({
  variant = 'primary',
  size = 'md',
  icon,
  loading,
  disabled,
  type = 'button',
  className,
  children,
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={buttonClasses(variant, size, className)}
      {...rest}
    >
      <Content icon={icon} size={size} loading={loading}>
        {children}
      </Content>
    </button>
  );
}

interface ButtonLinkProps extends LinkProps {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: LucideIcon;
  className?: string;
}

// A link that looks like a button, for navigation actions.
export function ButtonLink({
  variant = 'primary',
  size = 'md',
  icon,
  className,
  children,
  ...rest
}: ButtonLinkProps) {
  return (
    <Link className={buttonClasses(variant, size, className)} {...rest}>
      <Content icon={icon} size={size}>
        {children}
      </Content>
    </Link>
  );
}
