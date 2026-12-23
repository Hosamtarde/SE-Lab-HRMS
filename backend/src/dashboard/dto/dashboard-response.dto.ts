import { ApiProperty } from '@nestjs/swagger';
import { Role } from '../../common/enums/role.enum';
import {
  AttendanceStatus,
  EmployeeDashboard,
  RequestStatusCounts,
  TeamDashboard,
} from '../dashboard.types';

// Documentation of GET /api/dashboard; the service still returns the
// interfaces. The answer is one of the two dashboards below (BR-13).

type OwnAttendance = EmployeeDashboard['attendance'];
type TeamAttendance = TeamDashboard['attendance'];
type TeamRequests = TeamDashboard['requests'];
type TeamPendingCounts = TeamRequests['pending'];

export class OwnAttendanceDto implements OwnAttendance {
  status: AttendanceStatus;
  @ApiProperty({ type: String, nullable: true, example: '08:00:00' })
  checkInTime: string | null;
  @ApiProperty({ type: String, nullable: true, example: null })
  checkOutTime: string | null;
  /** null until check-out */
  @ApiProperty({ type: Number, nullable: true, example: null })
  workingHours: number | null;
}

/** The own requests of the user per status, all three types together */
export class RequestStatusCountsDto implements RequestStatusCounts {
  pending: number;
  approved: number;
  rejected: number;
}

/** Dashboard of an Employee: own data only */
export class EmployeeDashboardDto implements EmployeeDashboard {
  @ApiProperty({ enum: [Role.Employee] })
  role: Role.Employee;
  @ApiProperty({ enum: ['self'] })
  scope: 'self';
  attendance: OwnAttendanceDto;
  requests: RequestStatusCountsDto;
}

/** Active employees of the scope and their attendance today */
export class TeamAttendanceDto implements TeamAttendance {
  totalEmployees: number;
  /** Checked in today, not checked out yet */
  checkedIn: number;
  /** Checked in and out today */
  checkedOut: number;
  notCheckedIn: number;
}

/** Pending requests of the scope per type */
export class PendingCountsDto implements TeamPendingCounts {
  total: number;
  leave: number;
  loan: number;
  permission: number;
}

export class TeamRequestsDto implements TeamRequests {
  pending: PendingCountsDto;
}

/** Dashboard of a Manager (scope team: the employees they manage) or the HR Admin (scope company) */
export class TeamDashboardDto implements TeamDashboard {
  @ApiProperty({ enum: [Role.Manager, Role.HRAdmin] })
  role: Role.Manager | Role.HRAdmin;
  @ApiProperty({ enum: ['team', 'company'] })
  scope: 'team' | 'company';
  attendance: TeamAttendanceDto;
  requests: TeamRequestsDto;
}
