import { NavLink } from 'react-router-dom';
import { cn } from '../../lib/cn';

export interface SectionTab {
  label: string;
  to: string;
}

export function SectionTabs({
  label,
  tabs,
  className,
}: {
  label: string;
  tabs: SectionTab[];
  className?: string;
}) {
  return (
    <nav
      aria-label={label}
      className={cn('scrollbar-thin -mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0', className)}
    >
      <ul className="inline-flex min-w-max gap-1 rounded-2xl border border-ink-200/80 bg-white p-1 shadow-card">
        {tabs.map((tab) => (
          <li key={tab.to}>
            <NavLink
              to={tab.to}
              end
              className={({ isActive }) =>
                cn(
                  'flex h-10 items-center gap-2 whitespace-nowrap rounded-xl px-4 text-sm font-medium transition-colors duration-150',
                  isActive
                    ? 'bg-brand-700 text-white shadow-sm'
                    : 'text-ink-600 hover:bg-brand-50 hover:text-brand-800',
                )
              }
            >
              {tab.label}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
