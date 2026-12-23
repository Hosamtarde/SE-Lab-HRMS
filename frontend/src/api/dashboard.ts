import { apiRequest } from './client';

export type AttendanceStatus = 'NotCheckedIn' | 'CheckedIn' | 'CheckedOut';

// GET /api/dashboard for an Employee: the own attendance today and the own
// requests of the three types per status. Times are HH:MM:SS in the server's
// timezone; workingHours is in decimal hours and is null until the check-out.
export interface EmployeeDashboard {
  role: 'Employee';
  scope: 'self';
  attendance: {
    status: AttendanceStatus;
    checkInTime: string | null;
    checkOutTime: string | null;
    workingHours: number | null;
  };
  requests: {
    pending: number;
    approved: number;
    rejected: number;
  };
}

// The active employees of the scope today and their Pending requests per type.
interface ScopeDashboard {
  attendance: {
    totalEmployees: number;
    checkedIn: number;
    checkedOut: number;
    notCheckedIn: number;
  };
  requests: {
    pending: {
      total: number;
      leave: number;
      loan: number;
      permission: number;
    };
  };
}

// GET /api/dashboard for a Manager: the employees he or she manages.
export interface ManagerDashboard extends ScopeDashboard {
  role: 'Manager';
  scope: 'team';
}

// GET /api/dashboard for an HR Admin: every employee of the company.
export interface AdminDashboard extends ScopeDashboard {
  role: 'HR Admin';
  scope: 'company';
}

export type Dashboard = EmployeeDashboard | ManagerDashboard | AdminDashboard;

// GET /api/dashboard: the scope comes from the role in the token.
export function getDashboard(): Promise<Dashboard> {
  return apiRequest<Dashboard>('/dashboard');
}
