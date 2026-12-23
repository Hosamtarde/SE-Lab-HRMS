import { Repository } from 'typeorm';
import { Notification } from '../entities/notification.entity';
import { NotificationsRepository } from './notifications.repository';

describe('NotificationsRepository', () => {
  const notifications = {
    insert: jest.fn(),
    findOneOrFail: jest.fn(),
    find: jest.fn(),
    findOne: jest.fn(),
    count: jest.fn(),
    update: jest.fn(),
  };
  const repository = new NotificationsRepository(
    notifications as unknown as Repository<Notification>,
  );

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('always saves a new notification as unread and reads it back', async () => {
    notifications.insert.mockResolvedValue({
      identifiers: [{ notificationId: 9 }],
    });
    notifications.findOneOrFail.mockResolvedValue({ notificationId: 9 });

    await repository.create({
      userId: 12,
      title: 'Loan request approved',
      message: 'Your loan request was approved.',
      notificationType: 'request',
    });

    expect(notifications.insert).toHaveBeenCalledWith(
      expect.objectContaining({ userId: 12, isRead: false }),
    );
    expect(notifications.findOneOrFail).toHaveBeenCalledWith(
      expect.objectContaining({ where: { notificationId: 9 } }),
    );
  });

  it('lists the notifications of one user, newest first', async () => {
    notifications.find.mockResolvedValue([]);

    await repository.findByUser(12);

    expect(notifications.find).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId: 12 },
        order: { createdAt: 'DESC', notificationId: 'DESC' },
      }),
    );
  });

  it('counts only the unread notifications of the user', async () => {
    notifications.count.mockResolvedValue(3);

    await expect(repository.countUnread(12)).resolves.toBe(3);
    expect(notifications.count).toHaveBeenCalledWith({
      where: { userId: 12, isRead: false },
    });
  });

  it('finds a notification only together with its owner', async () => {
    notifications.findOne.mockResolvedValue(null);

    await expect(repository.findOwn(9, 12)).resolves.toBeNull();
    expect(notifications.findOne).toHaveBeenCalledWith(
      expect.objectContaining({ where: { notificationId: 9, userId: 12 } }),
    );
  });

  it('marks as read only a notification of the same user', async () => {
    await repository.markRead(9, 12);

    expect(notifications.update).toHaveBeenCalledWith(
      { notificationId: 9, userId: 12 },
      { isRead: true },
    );
  });
});
