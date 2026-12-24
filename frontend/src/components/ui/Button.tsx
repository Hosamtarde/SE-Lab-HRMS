import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { Link, type LinkProps } from 'react-router-dom';
import type { LucideIcon } from 'lucide-react';
import { cn } from '../../lib/cn';
import { Spinner } from './Spinner';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'subtle' | 'danger' | 'dangerOutline';
export type ButtonSize = 'sm' | 'md' | 'lg';

const variants: Record<ButtonVariant, string> = {
  primary:
    'bg-brand-700 text-white shadow-sm hover:bg-brand-800 active:bg-brand-900 disabled:bg-brand-300 disabled:text-brand-950 disabled:shadow-none',
  secondary:
    'border border-ink-200 bg-white text-ink-800 shadow-sm hover:border-ink-300 hover:bg-ink-50 active:bg-ink-100 disabled:text-ink-500',
  ghost: 'text-ink-700 hover:bg-ink-100 active:bg-ink-200 disabled:text-ink-500',
  subtle: 'bg-brand-50 text-brand-800 hover:bg-brand-100 active:bg-brand-200 disabled:text-ink-500',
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
    'inline-flex shrink-0 select-none items-center justify-center whitespace-nowrap rounded-control font-medium transition-[color,background-color,border-color,box-shadow,transform] duration-150 active:scale-[0.98] disabled:cursor-not-allowed disabled:active:scale-100',
    variants[variant],
    sizes[size],
    className,
  );
}

interface ContentProps {
  icon?: LucideIcon;
  iconEnd?: LucideIcon;
  size: ButtonSize;
  loading?: boolean;
  children?: ReactNode;
}

function Content({ icon: Icon, iconEnd: IconEnd, size, loading, children }: ContentProps) {
  return (
    <>
      {loading ? (
        <Spinner className={iconSizes[size]} />
      ) : (
        Icon && <Icon className={iconSizes[size]} strokeWidth={1.75} aria-hidden="true" />
      )}
      {children}
      {IconEnd && <IconEnd className={iconSizes[size]} strokeWidth={1.75} aria-hidden="true" />}
    </>
  );
}

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: LucideIcon;
  iconEnd?: LucideIcon;
  loading?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    variant = 'primary',
    size = 'md',
    icon,
    iconEnd,
    loading,
    disabled,
    type = 'button',
    className,
    children,
    ...rest
  },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={buttonClasses(variant, size, className)}
      {...rest}
    >
      <Content icon={icon} iconEnd={iconEnd} size={size} loading={loading}>
        {children}
      </Content>
    </button>
  );
});

interface ButtonLinkProps extends LinkProps {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: LucideIcon;
  iconEnd?: LucideIcon;
  className?: string;
}

export function ButtonLink({
  variant = 'primary',
  size = 'md',
  icon,
  iconEnd,
  className,
  children,
  ...rest
}: ButtonLinkProps) {
  return (
    <Link className={buttonClasses(variant, size, className)} {...rest}>
      <Content icon={icon} iconEnd={iconEnd} size={size}>
        {children}
      </Content>
    </Link>
  );
}

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  icon: LucideIcon;
  label: string;
  variant?: 'ghost' | 'secondary';
  size?: 'sm' | 'md';
}

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { icon: Icon, label, variant = 'ghost', size = 'md', className, type = 'button', ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      aria-label={label}
      title={label}
      className={cn(
        'relative inline-flex shrink-0 items-center justify-center rounded-control text-ink-600 transition-[color,background-color,transform] duration-150 hover:text-ink-900 active:scale-95 disabled:cursor-not-allowed disabled:opacity-50',
        variant === 'ghost'
          ? 'hover:bg-ink-100 active:bg-ink-200'
          : 'border border-ink-200 bg-white shadow-sm hover:bg-ink-50',
        size === 'sm' ? 'size-8' : 'size-9',
        className,
      )}
      {...rest}
    >
      <Icon className={size === 'sm' ? 'size-4' : 'size-5'} strokeWidth={1.75} aria-hidden="true" />
    </button>
  );
});
