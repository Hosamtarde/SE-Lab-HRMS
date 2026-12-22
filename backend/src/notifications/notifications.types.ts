// One entry of GET /api/notifications and the answer of
// PATCH /api/notifications/:id/read.
export interface NotificationItem {
  notificationId: number;
  title: string;
  message: string;
  notificationType: string | null;
  isRead: boolean;
  createdAt: Date;
}

// The answer of GET /api/notifications/unread-count.
export interface UnreadCount {
  count: number;
}
