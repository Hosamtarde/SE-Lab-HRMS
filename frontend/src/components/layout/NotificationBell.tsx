import { useCallback, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, CheckCheck } from 'lucide-react';
import {
  listNotifications,
  markNotificationRead,
  type NotificationItem,
} from '../../api/notifications';
import { cn } from '../../lib/cn';
import { relativeTime } from '../../lib/relativeTime';
import { ErrorState, IconButton, Popover, SkeletonRows } from '../ui';
import { tileClass } from './tile';

const LATEST = 8;

const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error));

export function NotificationBell({ unread }: { unread: number }) {
  const [items, setItems] = useState<NotificationItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const shownCount = unread > 99 ? '99+' : String(unread);

  const load = useCallback(() => {
    setItems(null);
    setError(null);
    listNotifications()
      .then((list) => setItems(list.slice(0, LATEST)))
      .catch((caught: unknown) => setError(errorText(caught)));
  }, []);

  async function markRead(notification: NotificationItem) {
    setBusyId(notification.notificationId);
    try {
      await markNotificationRead(notification.notificationId);
      setItems(
        (current) =>
          current?.map((entry) =>
            entry.notificationId === notification.notificationId ? { ...entry, isRead: true } : entry,
          ) ?? null,
      );
    } catch (caught) {
      setError(errorText(caught));
    } finally {
      setBusyId(null);
    }
  }

  let body;
  if (error) {
    body = <ErrorState compact title="Could not load notifications" description={error} onRetry={load} />;
  } else if (!items) {
    body = <SkeletonRows rows={3} />;
  } else if (items.length === 0) {
    body = <p className="px-4 py-10 text-center text-sm text-ink-600">No notifications yet.</p>;
  } else {
    body = (
      <ul className="scrollbar-thin max-h-[60vh] divide-y divide-ink-100 overflow-y-auto">
        {items.map((item) => (
          <li
            key={item.notificationId}
            className={cn(
              'flex gap-3 px-4 py-3.5 transition-colors hover:bg-ink-50',
              !item.isRead && 'bg-brand-50/50',
            )}
          >
            <span
              className={cn(
                'mt-2 size-2 shrink-0 rounded-full',
                item.isRead ? 'bg-transparent' : 'bg-brand-600',
              )}
              aria-hidden="true"
            />
            <div className="min-w-0 flex-1">
              <p className={cn('break-words text-sm text-ink-900', !item.isRead && 'font-semibold')}>
                {item.title}
                {!item.isRead && <span className="sr-only"> (unread)</span>}
              </p>
              <p className="mt-0.5 line-clamp-2 break-words text-sm text-ink-600">{item.message}</p>
              <p className="mt-1 text-xs text-ink-600">
                <time dateTime={item.createdAt}>{relativeTime(item.createdAt)}</time>
              </p>
            </div>
            {!item.isRead && (
              <IconButton
                icon={CheckCheck}
                size="sm"
                label={`Mark "${item.title}" as read`}
                disabled={busyId !== null}
                onClick={() => void markRead(item)}
                className="-mr-1.5 hover:bg-brand-100 hover:text-brand-800"
              />
            )}
          </li>
        ))}
      </ul>
    );
  }

  return (
    <Popover
      className="w-[min(92vw,400px)]"
      trigger={({ open, toggle, id }) => (
        <button
          type="button"
          aria-label={unread > 0 ? `Notifications, ${shownCount} unread` : 'Notifications'}
          title="Notifications"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => {
            if (!open) {
              load();
            }
            toggle();
          }}
          className={cn(tileClass, open && 'border-brand-200 bg-brand-50 text-brand-700')}
        >
          <Bell className="size-5" strokeWidth={1.75} aria-hidden="true" />
          {unread > 0 && (
            <span className="absolute -top-1.5 -right-1.5 grid h-[18px] min-w-[18px] place-items-center" aria-hidden="true">
              <span className="absolute inset-0 animate-ping-soft rounded-full bg-accent/70" />
              <span className="tabular relative grid h-[18px] min-w-[18px] place-items-center rounded-full bg-accent px-1 text-[11px] leading-none font-bold text-ink-900 ring-2 ring-white">
                {shownCount}
              </span>
            </span>
          )}
        </button>
      )}
    >
      {(close) => (
        <div role="dialog" aria-label="Latest notifications">
          <div className="flex items-center justify-between border-b border-ink-100 px-4 py-3">
            <p className="font-semibold text-ink-900">Notifications</p>
            {unread > 0 && <span className="text-sm text-ink-600">{`${shownCount} unread`}</span>}
          </div>
          {body}
          <div className="border-t border-ink-100 p-1.5">
            <Link
              to="/notifications"
              onClick={close}
              className="block rounded-control py-2 text-center text-sm font-medium text-brand-700 hover:bg-brand-50"
            >
              View all notifications
            </Link>
          </div>
        </div>
      )}
    </Popover>
  );
}
