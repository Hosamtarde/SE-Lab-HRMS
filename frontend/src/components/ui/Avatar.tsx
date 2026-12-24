import { cn } from '../../lib/cn';

const sizes = {
  sm: 'size-8 text-xs',
  md: 'size-10 text-sm',
  lg: 'size-14 text-lg',
};

interface AvatarProps {
  firstName: string;
  lastName?: string;
  size?: keyof typeof sizes;
  className?: string;
}

function initialsOf(firstName: string, lastName = ''): string {
  return `${firstName.trim().charAt(0)}${lastName.trim().charAt(0)}`.toUpperCase();
}

export function Avatar({ firstName, lastName, size = 'sm', className }: AvatarProps) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'grid shrink-0 select-none place-items-center rounded-full bg-brand-100 font-semibold text-brand-800 ring-2 ring-white',
        sizes[size],
        className,
      )}
    >
      {initialsOf(firstName, lastName)}
    </span>
  );
}

interface PersonCellProps {
  name: string;
  subtitle?: string | null;
}

export function PersonCell({ name, subtitle }: PersonCellProps) {
  const [firstName = '', ...rest] = name.split(' ');
  return (
    <span className="flex min-w-0 items-center gap-2.5">
      <Avatar firstName={firstName} lastName={rest[rest.length - 1]} size="md" />
      <span className="min-w-0 text-left">
        <span className="block truncate text-[15px] font-semibold text-ink-900">{name}</span>
        {subtitle && <span className="block truncate text-xs text-ink-600">{subtitle}</span>}
      </span>
    </span>
  );
}
