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
