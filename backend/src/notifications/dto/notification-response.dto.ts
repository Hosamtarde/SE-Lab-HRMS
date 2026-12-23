import { ApiProperty } from '@nestjs/swagger';
import { NotificationItem, UnreadCount } from '../notifications.types';

// Documentation of the notification responses; the service still returns the
// interfaces.

export class NotificationItemDto implements NotificationItem {
  notificationId: number;
  @ApiProperty({ example: 'Leave request approved' })
  title: string;
  message: string;
  @ApiProperty({ type: String, nullable: true, example: 'request' })
  notificationType: string | null;
  isRead: boolean;
  createdAt: Date;
}

export class UnreadCountDto implements UnreadCount {
  count: number;
}
