import { apiRequest } from './client';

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

// The answer of PATCH /api/requests/{type}/{id}/approve and /reject.
export type DecidedRequestItem = RequestItem & { approvedBy: number };

interface PendingRequestItemBase {
  // Unique only together with type: each type has its own table.
  id: number;
  employeeId: number;
  employeeName: string;
  // ISO date and time.
  createdAt: string;
}

export interface PendingLeaveItem extends PendingRequestItemBase {
  type: 'leave';
  details: {
    leaveType: string;
    // YYYY-MM-DD
    startDate: string;
    endDate: string;
    reason: string | null;
  };
}

export interface PendingLoanItem extends PendingRequestItemBase {
  type: 'loan';
  details: { loanAmount: number; reason: string | null };
}

export interface PendingPermissionItem extends PendingRequestItemBase {
  type: 'permission';
  details: {
    // YYYY-MM-DD
    permissionDate: string;
    // HH:MM:SS
    startTime: string;
    endTime: string;
    reason: string | null;
  };
}

// One entry of GET /api/requests/pending.
export type PendingRequestItem = PendingLeaveItem | PendingLoanItem | PendingPermissionItem;

export type Decision = 'approve' | 'reject';

// GET /api/requests/pending: the Pending requests the Manager or HR Admin may
// process, newest first.
export function listPendingRequests(): Promise<PendingRequestItem[]> {
  return apiRequest<PendingRequestItem[]>('/requests/pending');
}

function decideRequest(
  type: RequestType,
  id: number,
  decision: Decision,
): Promise<DecidedRequestItem> {
  return apiRequest<DecidedRequestItem>(`/requests/${type}/${id}/${decision}`, {
    method: 'PATCH',
  });
}

// PATCH /api/requests/{type}/{id}/approve
export const approveRequest = (type: RequestType, id: number) =>
  decideRequest(type, id, 'approve');

// PATCH /api/requests/{type}/{id}/reject
export const rejectRequest = (type: RequestType, id: number) =>
  decideRequest(type, id, 'reject');
