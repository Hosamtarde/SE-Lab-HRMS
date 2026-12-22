import { NavLink } from 'react-router-dom';
import type { NavItem } from '../../app/nav';
import { cn } from '../../lib/cn';

interface NavLinksProps {
  items: NavItem[];
  vertical?: boolean;
  onNavigate?: () => void;
}

export function NavLinks({ items, vertical, onNavigate }: NavLinksProps) {
  return (
    <ul className={cn('flex gap-1', vertical && 'flex-col')}>
      {items.map((item) => (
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
          </NavLink>
        </li>
      ))}
    </ul>
  );
}
