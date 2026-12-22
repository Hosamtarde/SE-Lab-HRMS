import { apiRequest } from './client';

// One entry of GET /api/notifications and the answer of
// PATCH /api/notifications/{id}/read.
export interface NotificationItem {
  notificationId: number;
  title: string;
  message: string;
  notificationType: string | null;
  isRead: boolean;
  // ISO date and time.
  createdAt: string;
}

// The answer of GET /api/notifications/unread-count.
export interface UnreadCount {
  count: number;
}

// Fired on window after a notification was marked as read, so the unread
// count in the top bar can be read again.
export const NOTIFICATIONS_READ_EVENT = 'notifications:read';

// GET /api/notifications: the own notifications, newest first.
export function listNotifications(): Promise<NotificationItem[]> {
  return apiRequest<NotificationItem[]>('/notifications');
}

// GET /api/notifications/unread-count
export function getUnreadCount(): Promise<UnreadCount> {
  return apiRequest<UnreadCount>('/notifications/unread-count');
}

// PATCH /api/notifications/{id}/read: marking a read notification again
// changes nothing.
export async function markNotificationRead(id: number): Promise<NotificationItem> {
  const notification = await apiRequest<NotificationItem>(`/notifications/${id}/read`, {
    method: 'PATCH',
  });
  window.dispatchEvent(new Event(NOTIFICATIONS_READ_EVENT));
  return notification;
}
