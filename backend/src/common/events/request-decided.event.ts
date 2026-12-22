// Observer pattern: the requests module publishes this event after a request
// was approved or rejected, and the notifications module listens to it. It
// lives in common so neither module imports the other.

export const REQUEST_DECIDED = 'request.decided';

export type DecidedRequestType = 'leave' | 'loan' | 'permission';

export type RequestDecision = 'Approved' | 'Rejected';

export class RequestDecidedEvent {
  constructor(
    readonly requestType: DecidedRequestType,
    // The id in the table of its type.
    readonly requestId: number,
    // The employee who submitted the request.
    readonly employeeId: number,
    readonly decision: RequestDecision,
    // The Manager or HR Admin who processed the request.
    readonly decidedById: number,
  ) {}
}
