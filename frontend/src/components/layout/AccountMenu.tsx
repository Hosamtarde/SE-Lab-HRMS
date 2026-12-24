import { Banknote, ChevronDown, LogOut } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import type { AuthUser, Role } from '../../auth/AuthContext';
import { cn } from '../../lib/cn';
import { Avatar, Badge, MenuDivider, MenuItem, Popover, type BadgeTone } from '../ui';

const ROLE_TONES: Record<Role, BadgeTone> = {
  Employee: 'neutral',
  Manager: 'info',
  'HR Admin': 'brand',
};

interface AccountMenuProps {
  user: AuthUser;
  onSignOut: () => void;
}

export function AccountMenu({ user, onSignOut }: AccountMenuProps) {
  const name = `${user.firstName} ${user.lastName}`;
  const navigate = useNavigate();
  return (
    <Popover
      className="w-72 p-1.5"
      trigger={({ open, toggle, id }) => (
        <button
          type="button"
          aria-label="Account menu"
          aria-expanded={open}
          aria-controls={id}
          onClick={toggle}
          className={cn(
            'flex h-10 items-center gap-2.5 rounded-xl border border-transparent py-1 pr-1 pl-1 text-left transition-colors duration-150 hover:border-ink-200/80 hover:bg-white xl:pr-2.5',
            open && 'border-ink-200/80 bg-white',
          )}
        >
          <span className="relative shrink-0">
            <Avatar firstName={user.firstName} lastName={user.lastName} />
            <span
              className="absolute -right-0.5 -bottom-0.5 size-3 rounded-full bg-success ring-2 ring-white"
              aria-hidden="true"
            />
          </span>
          <span className="hidden min-w-0 flex-col leading-tight xl:flex">
            <span className="max-w-40 truncate text-sm font-medium text-ink-900">{name}</span>
            <span className="truncate text-xs text-ink-600">{user.role}</span>
          </span>
          <ChevronDown
            className={cn(
              'hidden size-4 text-ink-500 transition-transform xl:block',
              open && 'rotate-180',
            )}
            strokeWidth={1.75}
            aria-hidden="true"
          />
        </button>
      )}
    >
      {(close) => (
        <div role="menu" aria-label="Account">
          <div className="flex items-center gap-3 px-2.5 py-2.5">
            <Avatar firstName={user.firstName} lastName={user.lastName} size="md" />
            <div className="min-w-0">
              <p className="truncate font-medium text-ink-900">{name}</p>
              <p className="truncate text-sm text-ink-600">{user.email}</p>
              <Badge tone={ROLE_TONES[user.role]} className="mt-1.5">
                {user.role}
              </Badge>
            </div>
          </div>
          <MenuDivider />
          <MenuItem
            icon={Banknote}
            onSelect={() => {
              close();
              navigate('/payroll/me');
            }}
          >
            My payslips
          </MenuItem>
          <MenuDivider />
          <MenuItem
            icon={LogOut}
            tone="danger"
            onSelect={() => {
              close();
              onSignOut();
            }}
          >
            Sign out
          </MenuItem>
        </div>
      )}
    </Popover>
  );
}
