import { Logger } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import {
  DecidedRequestType,
  RequestDecidedEvent,
  RequestDecision,
} from '../common/events/request-decided.event';
import { NotificationsService } from './notifications.service';
import { RequestDecidedListener } from './request-decided.listener';

const EMPLOYEE_ID = 12;
const MANAGER_ID = 5;

describe('RequestDecidedListener', () => {
  let listener: RequestDecidedListener;
  const notificationsService = { create: jest.fn() };

  beforeEach(async () => {
    jest.clearAllMocks();
    notificationsService.create.mockResolvedValue({});

    const moduleRef = await Test.createTestingModule({
      providers: [
        RequestDecidedListener,
        { provide: NotificationsService, useValue: notificationsService },
      ],
    }).compile();
    listener = moduleRef.get(RequestDecidedListener);
  });

  const cases: [DecidedRequestType, RequestDecision, string, string][] = [
    [
      'leave',
      'Approved',
      'Leave request approved',
      'Your leave request was approved.',
    ],
    [
      'leave',
      'Rejected',
      'Leave request rejected',
      'Your leave request was rejected.',
    ],
    [
      'loan',
      'Approved',
      'Loan request approved',
      'Your loan request was approved.',
    ],
    [
      'loan',
      'Rejected',
      'Loan request rejected',
      'Your loan request was rejected.',
    ],
    [
      'permission',
      'Approved',
      'Permission request approved',
      'Your permission request was approved.',
    ],
    [
      'permission',
      'Rejected',
      'Permission request rejected',
      'Your permission request was rejected.',
    ],
  ];

  it.each(cases)(
    'creates one unread notification for the employee of a %s request that was %s',
    async (type, decision, title, message) => {
      await listener.handle(
        new RequestDecidedEvent(type, 41, EMPLOYEE_ID, decision, MANAGER_ID),
      );

      expect(notificationsService.create).toHaveBeenCalledTimes(1);
      expect(notificationsService.create).toHaveBeenCalledWith({
        userId: EMPLOYEE_ID,
        title,
        message,
        notificationType: 'request',
      });
      expect(message.length).toBeLessThanOrEqual(255);
    },
  );

  it('logs a failed notification and does not throw', async () => {
    const logError = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
    notificationsService.create.mockRejectedValue(new Error('Database down'));

    await expect(
      listener.handle(
        new RequestDecidedEvent('loan', 7, EMPLOYEE_ID, 'Approved', MANAGER_ID),
      ),
    ).resolves.toBeUndefined();

    expect(logError).toHaveBeenCalledWith(
      'Could not create the notification for loan request 7',
      expect.stringContaining('Database down'),
    );
    logError.mockRestore();
  });

  it('logs a failure that is not an Error as text', async () => {
    const logError = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
    notificationsService.create.mockRejectedValue('timeout');

    await expect(
      listener.handle(
        new RequestDecidedEvent(
          'leave',
          41,
          EMPLOYEE_ID,
          'Rejected',
          MANAGER_ID,
        ),
      ),
    ).resolves.toBeUndefined();

    expect(logError).toHaveBeenCalledWith(
      'Could not create the notification for leave request 41',
      'timeout',
    );
    logError.mockRestore();
  });
});
