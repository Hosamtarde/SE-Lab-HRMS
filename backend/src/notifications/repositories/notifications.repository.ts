import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Notification } from '../entities/notification.entity';

export interface NewNotification {
  userId: number;
  title: string;
  message: string;
  notificationType: string;
}

const NOTIFICATION_SELECT = {
  notificationId: true,
  userId: true,
  title: true,
  message: true,
  notificationType: true,
  isRead: true,
  createdAt: true,
};

@Injectable()
export class NotificationsRepository {
  constructor(
    @InjectRepository(Notification)
    private readonly notifications: Repository<Notification>,
  ) {}

  // Always saved as unread.
  async create(values: NewNotification): Promise<Notification> {
    const { identifiers } = await this.notifications.insert({
      ...values,
      isRead: false,
    });
    return this.notifications.findOneOrFail({
      select: NOTIFICATION_SELECT,
      where: { notificationId: identifiers[0].notificationId as number },
    });
  }

  findByUser(userId: number): Promise<Notification[]> {
    return this.notifications.find({
      select: NOTIFICATION_SELECT,
      where: { userId },
      order: { createdAt: 'DESC', notificationId: 'DESC' },
    });
  }

  countUnread(userId: number): Promise<number> {
    return this.notifications.count({ where: { userId, isRead: false } });
  }

  // null when the id is unknown or the notification belongs to another user.
  findOwn(
    notificationId: number,
    userId: number,
  ): Promise<Notification | null> {
    return this.notifications.findOne({
      select: NOTIFICATION_SELECT,
      where: { notificationId, userId },
    });
  }

  async markRead(notificationId: number, userId: number): Promise<void> {
    await this.notifications.update(
      { notificationId, userId },
      { isRead: true },
    );
  }
}
