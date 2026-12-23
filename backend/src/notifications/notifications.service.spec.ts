import { NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Notification } from './entities/notification.entity';
import { NotificationsService } from './notifications.service';
import { NotificationsRepository } from './repositories/notifications.repository';

const USER_ID = 12;

const at = (time: string) => new Date(`2026-03-10T${time}.000Z`);

function notification(changes: Partial<Notification> = {}): Notification {
  return {
    notificationId: 1,
    userId: USER_ID,
    title: 'Leave request approved',
    message: 'Your leave request was approved.',
    notificationType: 'request',
    isRead: false,
    createdAt: at('08:00:00'),
    ...changes,
  } as Notification;
}

describe('NotificationsService', () => {
  let service: NotificationsService;

  const repository = {
    create: jest.fn(),
    findByUser: jest.fn(),
    countUnread: jest.fn(),
    findOwn: jest.fn(),
    markRead: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    repository.findByUser.mockResolvedValue([]);
    repository.markRead.mockResolvedValue(undefined);

    const moduleRef = await Test.createTestingModule({
      providers: [
        NotificationsService,
        { provide: NotificationsRepository, useValue: repository },
      ],
    }).compile();
    service = moduleRef.get(NotificationsService);
  });

  describe('create', () => {
    it('saves the notification and returns it without the user id', async () => {
      repository.create.mockResolvedValue(notification());
      const values = {
        userId: USER_ID,
        title: 'Leave request approved',
        message: 'Your leave request was approved.',
        notificationType: 'request',
      };

      const result = await service.create(values);

      expect(repository.create).toHaveBeenCalledWith(values);
      expect(result).toEqual({
        notificationId: 1,
        title: 'Leave request approved',
        message: 'Your leave request was approved.',
        notificationType: 'request',
        isRead: false,
        createdAt: at('08:00:00'),
      });
    });
  });

  describe('findMine', () => {
    it('reads only the notifications of the given user', async () => {
      await service.findMine(USER_ID);

      expect(repository.findByUser).toHaveBeenCalledWith(USER_ID);
    });

    it('returns an empty list when the user has no notifications', async () => {
      await expect(service.findMine(USER_ID)).resolves.toEqual([]);
    });

    it('lists the notifications newest first, with a fixed order on the same moment', async () => {
      repository.findByUser.mockResolvedValue([
        notification({ notificationId: 1, createdAt: at('08:00:00') }),
        notification({ notificationId: 2, createdAt: at('10:00:00') }),
        notification({ notificationId: 3, createdAt: at('09:00:00') }),
        notification({ notificationId: 4, createdAt: at('10:00:00') }),
      ]);

      const result = await service.findMine(USER_ID);

      expect(result.map((item) => item.notificationId)).toEqual([4, 2, 3, 1]);
      expect(result[0]).not.toHaveProperty('userId');
    });
  });

  describe('countUnread', () => {
    it('counts the unread notifications of the given user', async () => {
      repository.countUnread.mockResolvedValue(3);

      await expect(service.countUnread(USER_ID)).resolves.toEqual({ count: 3 });
      expect(repository.countUnread).toHaveBeenCalledWith(USER_ID);
    });
  });

  describe('markRead', () => {
    it('marks an own unread notification as read and returns it', async () => {
      repository.findOwn.mockResolvedValue(notification({ notificationId: 5 }));

      const result = await service.markRead(USER_ID, 5);

      expect(repository.findOwn).toHaveBeenCalledWith(5, USER_ID);
      expect(repository.markRead).toHaveBeenCalledWith(5, USER_ID);
      expect(result).toEqual(
        expect.objectContaining({ notificationId: 5, isRead: true }),
      );
    });

    it('is idempotent: a read notification is returned as read without a second update', async () => {
      repository.findOwn.mockResolvedValue(
        notification({ notificationId: 5, isRead: true }),
      );

      const result = await service.markRead(USER_ID, 5);

      expect(repository.markRead).not.toHaveBeenCalled();
      expect(result).toEqual(
        expect.objectContaining({ notificationId: 5, isRead: true }),
      );
    });

    it('answers 404 for an unknown id or a notification of another user', async () => {
      repository.findOwn.mockResolvedValue(null);

      const error = await service
        .markRead(USER_ID, 99)
        .catch((caught: unknown) => caught);

      expect(error).toBeInstanceOf(NotFoundException);
      expect((error as Error).message).toBe('Notification not found');
      expect(repository.markRead).not.toHaveBeenCalled();
    });
  });
});
