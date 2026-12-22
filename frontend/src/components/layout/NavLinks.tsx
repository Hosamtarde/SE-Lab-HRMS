import { NavLink } from 'react-router-dom';
import type { NavItem } from '../../app/nav';
import { cn } from '../../lib/cn';
import { Badge } from '../ui';

interface NavLinksProps {
  items: NavItem[];
  vertical?: boolean;
  onNavigate?: () => void;
  // A count shown next to a link, by the link's path. Zero shows nothing.
  counts?: Partial<Record<string, number>>;
}

export function NavLinks({ items, vertical, onNavigate, counts }: NavLinksProps) {
  return (
    <ul className={cn('flex gap-1', vertical && 'flex-col')}>
      {items.map((item) => {
        const count = counts?.[item.to] ?? 0;
        return (
          <li key={item.to}>
            <NavLink
              to={item.to}
              end={item.end || item.to === '/'}
              onClick={onNavigate}
              className={({ isActive }) =>
                cn(
                  'flex h-10 items-center whitespace-nowrap rounded-control px-3 text-base font-medium transition-colors',
                  isActive
                    ? 'bg-brand-50 text-brand-700 ring-1 ring-inset ring-brand-200'
                    : 'text-ink-600 hover:bg-ink-50 hover:text-ink-900',
                )
              }
            >
              {item.label}
              {count > 0 && (
                <>
                  {/* Keeps "Notifications 3 unread" as the name read out. */}{' '}
                  <Badge
                    tone="brand"
                    className="ml-2 h-5 min-w-5 justify-center bg-brand-700 px-1.5 text-white ring-brand-700"
                  >
                    {count > 99 ? '99+' : count}{' '}
                    <span className="sr-only">unread</span>
                  </Badge>
                </>
              )}
            </NavLink>
          </li>
        );
      })}
    </ul>
  );
}
