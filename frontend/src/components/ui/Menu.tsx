import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '../../lib/cn';

const ITEM_KEYS = ['ArrowDown', 'ArrowUp', 'Home', 'End'];

function moveFocus(event: KeyboardEvent<HTMLElement>, root: HTMLElement | null) {
  if (!root || !ITEM_KEYS.includes(event.key)) {
    return;
  }
  const items = Array.from(root.querySelectorAll<HTMLElement>('[role="menuitem"]'));
  if (items.length === 0) {
    return;
  }
  event.preventDefault();
  const current = items.indexOf(document.activeElement as HTMLElement);
  const last = items.length - 1;
  const next = {
    ArrowDown: current < 0 || current === last ? 0 : current + 1,
    ArrowUp: current <= 0 ? last : current - 1,
    Home: 0,
    End: last,
  }[event.key as 'ArrowDown' | 'ArrowUp' | 'Home' | 'End'];
  items[next].focus();
}

interface TriggerProps {
  open: boolean;
  toggle: () => void;
  id: string;
}

interface PopoverProps {
  trigger: (props: TriggerProps) => ReactNode;
  children: (close: () => void) => ReactNode;
  align?: 'start' | 'end';
  className?: string;
  wrapperClassName?: string;
  fixed?: boolean;
}

const MENU_ROOM = 220;

function fixedPlace(anchor: HTMLElement): Partial<CSSStyleDeclaration> {
  const rect = anchor.getBoundingClientRect();
  const right = `${window.innerWidth - rect.right}px`;
  return rect.bottom + MENU_ROOM > window.innerHeight && rect.top > MENU_ROOM
    ? { position: 'fixed', right, top: '', bottom: `${window.innerHeight - rect.top + 6}px` }
    : { position: 'fixed', right, bottom: '', top: `${rect.bottom + 6}px` };
}

export function Popover({
  trigger,
  children,
  align = 'end',
  className,
  wrapperClassName,
  fixed,
}: PopoverProps) {
  const [open, setOpen] = useState(false);
  const wrapper = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const id = useId();
  const close = useCallback(() => setOpen(false), []);
  const toggle = useCallback(() => setOpen((value) => !value), []);
  const placePanel = useCallback(
    (node: HTMLDivElement | null) => {
      panel.current = node;
      if (node && fixed && wrapper.current) {
        Object.assign(node.style, fixedPlace(wrapper.current));
      }
    },
    [fixed],
  );

  useEffect(() => {
    if (!open) {
      return;
    }
    panel.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
    function onPointerDown(event: PointerEvent) {
      if (!wrapper.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    function onKeyDown(event: globalThis.KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false);
        wrapper.current?.querySelector<HTMLElement>('button')?.focus();
      }
    }
    function follow() {
      if (panel.current && wrapper.current) {
        Object.assign(panel.current.style, fixedPlace(wrapper.current));
      }
    }
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    if (fixed) {
      window.addEventListener('scroll', follow, true);
      window.addEventListener('resize', follow);
    }
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('scroll', follow, true);
      window.removeEventListener('resize', follow);
    };
  }, [open, fixed]);

  return (
    <div ref={wrapper} className={cn('relative', wrapperClassName)}>
      {trigger({ open, toggle, id })}
      {open && (
        <div
          ref={placePanel}
          id={id}
          onKeyDown={(event) => moveFocus(event, panel.current)}
          className={cn(
            'scrollbar-thin z-40 max-h-[calc(100dvh-5rem)] max-w-[calc(100vw-1rem)] animate-scale-in overflow-y-auto rounded-surface border border-ink-200 bg-white shadow-md',
            !fixed && 'absolute top-full mt-1.5',
            !fixed && (align === 'end' ? 'right-0' : 'left-0'),
            className,
          )}
        >
          {children(close)}
        </div>
      )}
    </div>
  );
}

interface MenuItemProps {
  icon?: LucideIcon;
  children: ReactNode;
  onSelect: () => void;
  tone?: 'default' | 'danger';
}

export function MenuItem({ icon: Icon, children, onSelect, tone = 'default' }: MenuItemProps) {
  const classes = cn(
    'flex w-full items-center gap-2.5 rounded-control px-2.5 py-2 text-left text-base transition-colors focus-visible:outline-offset-0',
    tone === 'danger'
      ? 'text-danger hover:bg-danger-bg focus-visible:bg-danger-bg'
      : 'text-ink-700 hover:bg-ink-50 hover:text-ink-900 focus-visible:bg-ink-50',
  );
  return (
    <button type="button" onClick={onSelect} className={classes} role="menuitem">
      {Icon && <Icon className="size-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />}
      {children}
    </button>
  );
}

export function MenuDivider() {
  return <div className="my-1 h-px bg-ink-100" role="separator" />;
}
