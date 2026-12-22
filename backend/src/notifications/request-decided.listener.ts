import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import {
  DecidedRequestType,
  REQUEST_DECIDED,
  RequestDecidedEvent,
  RequestDecision,
} from '../common/events/request-decided.event';
import { NotificationsService } from './notifications.service';

export const REQUEST_NOTIFICATION_TYPE = 'request';

const TYPE_LABELS: Record<DecidedRequestType, string> = {
  leave: 'Leave',
  loan: 'Loan',
  permission: 'Permission',
};

const DECISION_WORDS: Record<RequestDecision, string> = {
  Approved: 'approved',
  Rejected: 'rejected',
};

// Observer pattern: the observer of RequestDecidedEvent. It tells the
// employee that his or her request was processed. The text names only the
// type of the request, never its details such as a loan amount.
@Injectable()
export class RequestDecidedListener {
  private readonly logger = new Logger(RequestDecidedListener.name);

  constructor(private readonly notificationsService: NotificationsService) {}

  // Never throws: the decision is already saved, so a failed notification is
  // only logged and never fails the approve or reject answer.
  @OnEvent(REQUEST_DECIDED)
  async handle(event: RequestDecidedEvent): Promise<void> {
    const type = TYPE_LABELS[event.requestType];
    const decision = DECISION_WORDS[event.decision];
    try {
      await this.notificationsService.create({
        userId: event.employeeId,
        title: `${type} request ${decision}`,
        message: `Your ${type.toLowerCase()} request was ${decision}.`,
        notificationType: REQUEST_NOTIFICATION_TYPE,
      });
    } catch (error) {
      this.logger.error(
        `Could not create the notification for ${event.requestType} request ${event.requestId}`,
        error instanceof Error ? error.stack : String(error),
      );
    }
  }
}
