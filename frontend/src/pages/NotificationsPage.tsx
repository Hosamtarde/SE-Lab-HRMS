import { useCallback, useEffect, useState } from 'react';
import { Bell, CheckCheck } from 'lucide-react';
import {
  listNotifications,
  markNotificationRead,
  type NotificationItem,
} from '../api/notifications';
import { ErrorMessage } from '../components/ErrorMessage';
import { PageHeader } from '../components/layout/PageHeader';
import { Badge, EmptyState, ErrorState, IconButton, Panel, SkeletonRows } from '../components/ui';
import { cn } from '../lib/cn';
import { relativeTime } from '../lib/relativeTime';

function receivedAt(createdAt: string): string {
  return new Date(createdAt).toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error));

interface NotificationListProps {
  notifications: NotificationItem[];
  busyId: number | null;
  onMarkRead: (notification: NotificationItem) => void;
}

function NotificationList({ notifications, busyId, onMarkRead }: NotificationListProps) {
  return (
    <ul className="divide-y divide-ink-100">
      {notifications.map((notification) => {
        const unread = !notification.isRead;
        return (
          <li
            key={notification.notificationId}
            onClick={unread ? () => onMarkRead(notification) : undefined}
            className={cn(
              'flex items-start gap-3 px-5 py-4 transition-colors duration-150',
              unread ? 'cursor-pointer bg-brand-50/60 hover:bg-brand-50' : 'hover:bg-ink-50',
            )}
          >
            <span
              className={cn(
                'mt-2.5 size-2 shrink-0 rounded-full',
                unread ? 'bg-brand-600' : 'bg-transparent',
              )}
              aria-hidden="true"
            />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <p className={cn('break-words text-base text-ink-900', unread && 'font-semibold')}>
                  {notification.title}
                </p>
                {unread && (
                  <Badge tone="brand" dot>
                    Unread
                  </Badge>
                )}
              </div>
              <p className="mt-0.5 break-words text-sm text-ink-600">{notification.message}</p>
              <p className="mt-1 text-xs text-ink-600">
                <time dateTime={notification.createdAt} title={receivedAt(notification.createdAt)}>
                  {relativeTime(notification.createdAt)}
                </time>
              </p>
            </div>
            {unread && (
              <IconButton
                icon={CheckCheck}
                size="sm"
                label={`Mark "${notification.title}" as read`}
                disabled={busyId !== null}
                onClick={(event) => {
                  event.stopPropagation();
                  onMarkRead(notification);
                }}
                className="hover:bg-brand-100 hover:text-brand-800"
              />
            )}
          </li>
        );
      })}
    </ul>
  );
}

export function NotificationsPage() {
  const [notifications, setNotifications] = useState<NotificationItem[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);

  const fetchNotifications = useCallback(
    () =>
      listNotifications()
        .then(setNotifications)
        .catch((error: unknown) => {
          setNotifications(null);
          setLoadError(errorText(error));
        })
        .finally(() => setLoading(false)),
    [],
  );

  const load = useCallback(() => {
    setLoading(true);
    setLoadError(null);
    return fetchNotifications();
  }, [fetchNotifications]);

  useEffect(() => {
    void fetchNotifications();
  }, [fetchNotifications]);

  async function handleMarkRead(notification: NotificationItem) {
    if (busyId !== null) {
      return;
    }
    setBusyId(notification.notificationId);
    setActionError(null);
    try {
      const updated = await markNotificationRead(notification.notificationId);
      setNotifications(
        (current) =>
          current?.map((entry) =>
            entry.notificationId === updated.notificationId ? { ...entry, isRead: true } : entry,
          ) ?? null,
      );
    } catch (error) {
      setActionError(errorText(error));
    } finally {
      setBusyId(null);
    }
  }

  const unreadCount = notifications?.filter((entry) => !entry.isRead).length ?? 0;

  let content;
  if (loading) {
    content = <SkeletonRows rows={5} />;
  } else if (loadError) {
    content = (
      <ErrorState
        title="Could not load notifications"
        description={loadError}
        onRetry={() => void load()}
      />
    );
  } else if (!notifications || notifications.length === 0) {
    content = (
      <EmptyState
        icon={Bell}
        title="No notifications"
        description="You will see here when one of your requests is approved or rejected."
      />
    );
  } else {
    content = (
      <NotificationList notifications={notifications} busyId={busyId} onMarkRead={handleMarkRead} />
    );
  }

  return (
    <>
      <PageHeader title="Notifications" />
      <div className="flex flex-col gap-6">
        {actionError && <ErrorMessage message={actionError} />}
        <Panel
          flush
          title="Your notifications"
          description={
            !loading && notifications && notifications.length > 0
              ? `${unreadCount} unread, newest first`
              : undefined
          }
        >
          {content}
        </Panel>
      </div>
    </>
  );
}
