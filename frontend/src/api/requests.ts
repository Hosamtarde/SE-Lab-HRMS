export type RequestType = 'leave' | 'loan' | 'permission';

export type RequestStatus = 'Pending' | 'Approved' | 'Rejected';

interface RequestItemBase {
  // Unique only together with type: each type has its own table.
  requestId: number;
  reason: string | null;
  requestStatus: RequestStatus;
  // ISO date and time.
  createdAt: string;
}

export interface LeaveRequestItem extends RequestItemBase {
  type: 'leave';
  leaveType: string;
  // YYYY-MM-DD
  startDate: string;
  endDate: string;
}

export interface LoanRequestItem extends RequestItemBase {
  type: 'loan';
  loanAmount: number;
}

export interface PermissionRequestItem extends RequestItemBase {
  type: 'permission';
  // YYYY-MM-DD
  permissionDate: string;
  // HH:MM:SS
  startTime: string;
  endTime: string;
}

// The answer of POST /api/requests/{type} and one entry of GET /api/requests/mine.
export type RequestItem = LeaveRequestItem | LoanRequestItem | PermissionRequestItem;

// The bodies of POST /api/requests/leave, /loan and /permission. The user
// comes from the token and the status is always Pending, so neither is sent.
export interface NewLeaveRequest {
  leaveType: string;
  startDate: string;
  endDate: string;
  reason: string;
}

export interface NewLoanRequest {
  loanAmount: number;
  reason: string;
}

export interface NewPermissionRequest {
  permissionDate: string;
  // HH:MM
  startTime: string;
  endTime: string;
  reason: string;
}
