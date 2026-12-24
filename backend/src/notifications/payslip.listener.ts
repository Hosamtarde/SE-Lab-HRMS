import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import {
  PAYSLIP_ISSUED,
  PAYSLIP_PAID,
  PayslipEvent,
} from '../common/events/payslip.event';
import { NotificationsService } from './notifications.service';

export const PAYROLL_NOTIFICATION_TYPE = 'payroll';

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

// "2026-11" -> "November 2026"
export function monthLabel(salaryMonth: string): string {
  const [year, month] = salaryMonth.split('-').map(Number);
  return `${MONTH_NAMES[month - 1]} ${year}`;
}

// Observer pattern: the observer of the payslip events. It tells the employee
// that a payslip was issued or paid. The text names only the month, never an
// amount.
@Injectable()
export class PayslipListener {
  private readonly logger = new Logger(PayslipListener.name);

  constructor(private readonly notificationsService: NotificationsService) {}

  @OnEvent(PAYSLIP_ISSUED)
  handleIssued(event: PayslipEvent): Promise<void> {
    return this.notify(
      event,
      'Payslip issued',
      `Your payslip for ${monthLabel(event.salaryMonth)} was issued.`,
    );
  }

  @OnEvent(PAYSLIP_PAID)
  handlePaid(event: PayslipEvent): Promise<void> {
    return this.notify(
      event,
      'Payslip paid',
      `Your payslip for ${monthLabel(event.salaryMonth)} was paid.`,
    );
  }

  // Never throws: the payslip is already saved, so a failed notification is
  // only logged and never fails the answer.
  private async notify(
    event: PayslipEvent,
    title: string,
    message: string,
  ): Promise<void> {
    try {
      await this.notificationsService.create({
        userId: event.employeeId,
        title,
        message,
        notificationType: PAYROLL_NOTIFICATION_TYPE,
      });
    } catch (error) {
      this.logger.error(
        `Could not create the notification for payslip ${event.payrollId}`,
        error instanceof Error ? error.stack : String(error),
      );
    }
  }
}
