import { RequestStatus } from '../common/enums/request-status.enum';

// BR-09: a request is one of these three types.
export enum RequestType {
  Leave = 'leave',
  Loan = 'loan',
  Permission = 'permission',
}

interface RequestItemBase {
  // The id in the table of its type, so it is unique only together with type.
  requestId: number;
  reason: string | null;
  requestStatus: RequestStatus;
  createdAt: Date;
}

export interface LeaveRequestItem extends RequestItemBase {
  type: RequestType.Leave;
  leaveType: string;
  // YYYY-MM-DD
  startDate: string;
  endDate: string;
}

export interface LoanRequestItem extends RequestItemBase {
  type: RequestType.Loan;
  // The DECIMAL(10,2) value as a number, not the string of the driver.
  loanAmount: number;
}

export interface PermissionRequestItem extends RequestItemBase {
  type: RequestType.Permission;
  // YYYY-MM-DD
  permissionDate: string;
  // HH:MM:SS
  startTime: string;
  endTime: string;
}

// The answer of the three submit routes and one entry of GET /api/requests/mine.
export type RequestItem =
  | LeaveRequestItem
  | LoanRequestItem
  | PermissionRequestItem;

// BR-11: the two outcomes of processing a Pending request.
export type Decision = RequestStatus.Approved | RequestStatus.Rejected;

// The answer of PATCH /api/requests/:type/:id/approve and /reject.
export type DecidedRequestItem = RequestItem & { approvedBy: number };

interface PendingRequestItemBase {
  // The id in the table of its type, so it is unique only together with type.
  id: number;
  employeeId: number;
  employeeName: string;
  createdAt: Date;
}

export interface PendingLeaveItem extends PendingRequestItemBase {
  type: RequestType.Leave;
  details: {
    leaveType: string;
    startDate: string;
    endDate: string;
    reason: string | null;
  };
}

export interface PendingLoanItem extends PendingRequestItemBase {
  type: RequestType.Loan;
  details: { loanAmount: number; reason: string | null };
}

export interface PendingPermissionItem extends PendingRequestItemBase {
  type: RequestType.Permission;
  details: {
    permissionDate: string;
    startTime: string;
    endTime: string;
    reason: string | null;
  };
}

// One entry of GET /api/requests/pending.
export type PendingRequestItem =
  | PendingLeaveItem
  | PendingLoanItem
  | PendingPermissionItem;

// A request read before it is processed, with the manager of its employee
// (employee_profiles.manager_id).
export interface ReviewTarget<T> {
  request: T;
  managerId: number | null;
}

// What the service needs from each request repository to process a request.
export interface ReviewableRequests<T> {
  findForReview(id: number): Promise<ReviewTarget<T> | null>;
  // false when the request is no longer Pending.
  updateStatusIfPending(
    id: number,
    status: Decision,
    approvedBy: number,
  ): Promise<boolean>;
}
