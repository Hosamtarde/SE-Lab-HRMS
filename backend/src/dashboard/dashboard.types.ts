import { Role } from '../common/enums/role.enum';

// The state of the user's attendance today.
export enum AttendanceStatus {
  NotCheckedIn = 'NotCheckedIn',
  CheckedIn = 'CheckedIn',
  CheckedOut = 'CheckedOut',
}

// The attendance record of one user today, as the dashboard reads it.
export interface OwnAttendanceRecord {
  // HH:MM:SS
  checkInTime: string | null;
  checkOutTime: string | null;
  workingHours: number | null;
}

// The own requests of one user per status, across the three request tables.
export interface RequestStatusCounts {
  pending: number;
  approved: number;
  rejected: number;
}

// The active employees of a scope and their attendance today.
export interface AttendanceCounts {
  totalEmployees: number;
  // A check-in today and no check-out yet.
  checkedIn: number;
  // A check-in and a check-out today.
  checkedOut: number;
}

// The Pending requests of a scope per request type.
export interface PendingCounts {
  leave: number;
  loan: number;
  permission: number;
}

// GET /api/dashboard for an Employee: the own data only (BR-13).
export interface EmployeeDashboard {
  role: Role.Employee;
  scope: 'self';
  attendance: {
    status: AttendanceStatus;
    checkInTime: string | null;
    checkOutTime: string | null;
    workingHours: number | null;
  };
  requests: RequestStatusCounts;
}

// GET /api/dashboard for a Manager (scope team) and an HR Admin (scope
// company) (BR-13).
export interface TeamDashboard {
  role: Role.Manager | Role.HRAdmin;
  scope: 'team' | 'company';
  attendance: AttendanceCounts & { notCheckedIn: number };
  requests: {
    pending: PendingCounts & { total: number };
  };
}

export type DashboardResponse = EmployeeDashboard | TeamDashboard;
