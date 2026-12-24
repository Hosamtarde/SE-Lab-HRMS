import { Link, useLocation } from 'react-router-dom';
import { isActivePath, type NavItem } from '../../app/nav';
import { cn } from '../../lib/cn';

interface NavLinksProps {
  items: NavItem[];
  vertical?: boolean;
  onNavigate?: () => void;
}

export function NavLinks({ items, vertical, onNavigate }: NavLinksProps) {
  const { pathname } = useLocation();
  return (
    <ul className={cn('flex gap-1', vertical && 'flex-col')}>
      {items.map((item) => {
        const { label, to, icon: Icon } = item;
        const isActive = isActivePath(item, pathname);
        return (
          <li key={to}>
            <Link
              to={to}
              aria-current={isActive ? 'page' : undefined}
              onClick={onNavigate}
              className={cn(
                'flex h-10 items-center gap-2 whitespace-nowrap rounded-xl px-3.5 text-sm font-medium transition-colors duration-150',
                vertical && 'h-11 px-3 text-base',
                isActive
                  ? 'bg-brand-700 text-white shadow-sm'
                  : 'text-ink-600 hover:bg-brand-50 hover:text-brand-800',
              )}
            >
              <Icon className="size-[18px] shrink-0" strokeWidth={1.75} aria-hidden="true" />
              {label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
