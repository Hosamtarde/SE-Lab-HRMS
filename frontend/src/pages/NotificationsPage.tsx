import { useCallback, useEffect, useState } from 'react';
import { Bell, Check } from 'lucide-react';
import {
  listNotifications,
  markNotificationRead,
  type NotificationItem,
} from '../api/notifications';
import { ErrorMessage } from '../components/ErrorMessage';
import { PageHeader } from '../components/layout/PageHeader';
import { Loading } from '../components/Loading';
import { Badge, Button, EmptyState, ErrorState, Panel } from '../components/ui';
import { cn } from '../lib/cn';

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
    <ul className="flex flex-col gap-3">
      {notifications.map((notification) => {
        const unread = !notification.isRead;
        return (
          <li
            key={notification.notificationId}
            // A click anywhere on an unread item marks it as read; keyboard
            // users use its "Mark as read" button.
            onClick={unread ? () => onMarkRead(notification) : undefined}
            className={cn(
              'flex flex-col gap-3 rounded-control border p-4 sm:flex-row sm:items-start sm:justify-between',
              unread
                ? 'cursor-pointer border-brand-200 bg-brand-50 hover:bg-brand-100'
                : 'border-ink-200 bg-white',
            )}
          >
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <p className="break-words font-semibold text-ink-900">{notification.title}</p>
                {unread && <Badge tone="brand">Unread</Badge>}
              </div>
              <p className="mt-1 break-words text-base text-ink-700">{notification.message}</p>
              <p className="mt-1 text-sm text-ink-600">
                <time dateTime={notification.createdAt}>{receivedAt(notification.createdAt)}</time>
              </p>
            </div>
            {unread && (
              <Button
                size="sm"
                variant="secondary"
                icon={Check}
                aria-label={`Mark "${notification.title}" as read`}
                loading={busyId === notification.notificationId}
                disabled={busyId !== null}
                onClick={(event) => {
                  event.stopPropagation();
                  onMarkRead(notification);
                }}
              >
                Mark as read
              </Button>
            )}
          </li>
        );
      })}
    </ul>
  );
}

// Every role sees its own notifications: a request of the user that was
// approved or rejected.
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

  // A retry shows the loading state again; the first load starts in it.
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
    content = <Loading />;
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
      <NotificationList
        notifications={notifications}
        busyId={busyId}
        onMarkRead={handleMarkRead}
      />
    );
  }

  return (
    <>
      <PageHeader title="Notifications" />
      <div className="flex flex-col gap-6">
        {actionError && <ErrorMessage message={actionError} />}
        <Panel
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
