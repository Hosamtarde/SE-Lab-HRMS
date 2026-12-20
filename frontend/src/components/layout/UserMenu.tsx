import { useEffect, useId, useRef, useState } from 'react';
import { ChevronDown, LogOut } from 'lucide-react';
import type { AuthUser, Role } from '../../auth/AuthContext';
import { cn } from '../../lib/cn';
import { Badge, Button, type BadgeTone } from '../ui';

const ROLE_TONES: Record<Role, BadgeTone> = {
  Employee: 'neutral',
  Manager: 'info',
  'HR Admin': 'brand',
};

function Avatar({ user, large }: { user: AuthUser; large?: boolean }) {
  return (
    <span
      className={cn(
        'grid shrink-0 place-items-center rounded-full bg-brand-100 font-semibold text-brand-800',
        large ? 'size-11 text-md' : 'size-9 text-sm',
      )}
      aria-hidden="true"
    >
      {`${user.firstName.charAt(0)}${user.lastName.charAt(0)}`.toUpperCase()}
    </span>
  );
}

interface UserMenuProps {
  user: AuthUser;
  onLogout: () => void;
}

export function UserMenu({ user, onLogout }: UserMenuProps) {
  const [open, setOpen] = useState(false);
  const wrapper = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const name = `${user.firstName} ${user.lastName}`;

  useEffect(() => {
    if (!open) {
      return;
    }
    function onPointerDown(event: PointerEvent) {
      if (!wrapper.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false);
        trigger.current?.focus();
      }
    }
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div ref={wrapper} className="relative">
      <button
        ref={trigger}
        type="button"
        aria-label="User menu"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((value) => !value)}
        className="flex items-center gap-2.5 rounded-control p-1 text-left transition-colors hover:bg-ink-50"
      >
        <Avatar user={user} />
        <span className="hidden min-w-0 flex-col leading-tight lg:flex">
          <span className="truncate text-sm font-medium text-ink-900">{name}</span>
          <span className="truncate text-xs text-ink-600">{user.role}</span>
        </span>
        <ChevronDown
          className={cn('hidden size-4 text-ink-500 transition-transform lg:block', open && 'rotate-180')}
          strokeWidth={1.75}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div
          id={panelId}
          className="absolute right-0 top-full z-40 mt-2 w-72 max-w-[calc(100vw-2rem)] animate-fade-in rounded-surface border border-ink-200 bg-white p-2 shadow-lg"
        >
          <div className="flex items-center gap-3 p-2">
            <Avatar user={user} large />
            <div className="min-w-0">
              <p className="truncate font-semibold text-ink-900">{name}</p>
              <p className="truncate text-sm text-ink-600">{user.email}</p>
              <Badge tone={ROLE_TONES[user.role]} className="mt-1.5">
                {user.role}
              </Badge>
            </div>
          </div>
          <div className="my-1 h-px bg-ink-100" role="separator" />
          <Button
            variant="dangerOutline"
            icon={LogOut}
            onClick={onLogout}
            className="mt-1 w-full justify-start border-transparent"
          >
            Logout
          </Button>
        </div>
      )}
    </div>
  );
}
