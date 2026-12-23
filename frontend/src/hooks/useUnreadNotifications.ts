import { useEffect, useState } from 'react';
import { getUnreadCount, NOTIFICATIONS_READ_EVENT } from '../api/notifications';

// The number of unread notifications of the signed-in user. Read when the top
// bar mounts and again after a notification was marked as read. A failed read
// keeps the last count: the top bar shows no error of its own.
export function useUnreadNotifications(enabled: boolean): number {
  const [count, setCount] = useState(0);

  useEffect(() => {
    if (!enabled) {
      return;
    }
    // Ignores a late answer after the top bar was closed.
    let ignore = false;

    function load() {
      getUnreadCount()
        .then((result) => {
          if (!ignore) {
            setCount(typeof result?.count === 'number' ? result.count : 0);
          }
        })
        .catch(() => {});
    }

    load();
    window.addEventListener(NOTIFICATIONS_READ_EVENT, load);
    return () => {
      ignore = true;
      window.removeEventListener(NOTIFICATIONS_READ_EVENT, load);
      // Back to 0 when it is disabled, for example after a sign-out.
      setCount(0);
    };
  }, [enabled]);

  return count;
}
