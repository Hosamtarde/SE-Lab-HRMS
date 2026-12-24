import { PayslipEvent } from '../common/events/payslip.event';
import { NotificationsService } from './notifications.service';
import {
  monthLabel,
  PAYROLL_NOTIFICATION_TYPE,
  PayslipListener,
} from './payslip.listener';

describe('PayslipListener', () => {
  const notifications = { create: jest.fn() };
  const listener = new PayslipListener(
    notifications as unknown as NotificationsService,
  );
  const event = new PayslipEvent(7, 3, '2026-11');

  beforeEach(() => {
    jest.clearAllMocks();
    notifications.create.mockResolvedValue({});
  });

  it('names the month', () => {
    expect(monthLabel('2026-01')).toBe('January 2026');
    expect(monthLabel('2026-12')).toBe('December 2026');
  });

  it('tells the employee that a payslip was issued, without an amount', async () => {
    await listener.handleIssued(event);

    expect(notifications.create).toHaveBeenCalledWith({
      userId: 3,
      title: 'Payslip issued',
      message: 'Your payslip for November 2026 was issued.',
      notificationType: PAYROLL_NOTIFICATION_TYPE,
    });
  });

  it('tells the employee that a payslip was paid', async () => {
    await listener.handlePaid(event);

    expect(notifications.create).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Payslip paid',
        message: 'Your payslip for November 2026 was paid.',
      }),
    );
  });

  it.each([new Error('database down'), 'not an error'])(
    'only logs a failed notification (%s)',
    async (failure) => {
      notifications.create.mockRejectedValue(failure);
      const log = jest
        .spyOn(listener['logger'], 'error')
        .mockImplementation(() => undefined);

      await expect(listener.handlePaid(event)).resolves.toBeUndefined();
      expect(log).toHaveBeenCalledWith(
        'Could not create the notification for payslip 7',
        expect.any(String),
      );
    },
  );
});
