import { Injectable, NotFoundException } from '@nestjs/common';
import { Notification } from './entities/notification.entity';
import {
  NewNotification,
  NotificationsRepository,
} from './repositories/notifications.repository';
import { NotificationItem, UnreadCount } from './notifications.types';

const NOTIFICATION_NOT_FOUND = 'Notification not found';

function toItem(notification: Notification): NotificationItem {
  return {
    notificationId: notification.notificationId,
    title: notification.title,
    message: notification.message,
    notificationType: notification.notificationType,
    isRead: notification.isRead,
    createdAt: notification.createdAt,
  };
}

// Newest first. Notifications created at the same moment keep a fixed order.
function newestFirst(a: NotificationItem, b: NotificationItem): number {
  return (
    new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime() ||
    b.notificationId - a.notificationId
  );
}

// The user always comes from the token: a user only reads and changes his or
// her own notifications.
@Injectable()
export class NotificationsService {
  constructor(private readonly notifications: NotificationsRepository) {}

  async create(values: NewNotification): Promise<NotificationItem> {
    return toItem(await this.notifications.create(values));
  }

  async findMine(userId: number): Promise<NotificationItem[]> {
    const notifications = await this.notifications.findByUser(userId);
    return notifications.map(toItem).sort(newestFirst);
  }

  async countUnread(userId: number): Promise<UnreadCount> {
    return { count: await this.notifications.countUnread(userId) };
  }

  // Idempotent: a notification that is already read stays read. A
  // notification of another user answers 404, so its existence is not revealed.
  async markRead(
    userId: number,
    notificationId: number,
  ): Promise<NotificationItem> {
    const notification = await this.notifications.findOwn(
      notificationId,
      userId,
    );
    if (!notification) {
      throw new NotFoundException(NOTIFICATION_NOT_FOUND);
    }
    if (!notification.isRead) {
      await this.notifications.markRead(notificationId, userId);
    }
    return toItem({ ...notification, isRead: true });
  }
}
