import { Injectable } from '@nestjs/common';
import { Clock } from '../attendance/clock';
import { AuthenticatedUser } from '../auth/auth.types';
import { Role } from '../common/enums/role.enum';
import {
  AttendanceStatus,
  DashboardResponse,
  EmployeeDashboard,
  OwnAttendanceRecord,
  TeamDashboard,
} from './dashboard.types';
import { DashboardRepository } from './repositories/dashboard.repository';

export function attendanceStatusOf(
  record: OwnAttendanceRecord | null,
): AttendanceStatus {
  if (record?.checkOutTime) {
    return AttendanceStatus.CheckedOut;
  }
  if (record?.checkInTime) {
    return AttendanceStatus.CheckedIn;
  }
  return AttendanceStatus.NotCheckedIn;
}

// BR-13: the Employee sees the own data, the Manager the data of the team
// (the employees he or she manages) and the HR Admin the data of every
// employee. The user always comes from the token and "today" from the server
// clock. Only active employees are counted.
@Injectable()
export class DashboardService {
  constructor(
    private readonly dashboard: DashboardRepository,
    private readonly clock: Clock,
  ) {}

  getDashboard(user: AuthenticatedUser): Promise<DashboardResponse> {
    switch (user.role) {
      case Role.HRAdmin:
        return this.teamDashboard(Role.HRAdmin, 'company', null);
      case Role.Manager:
        return this.teamDashboard(Role.Manager, 'team', user.userId);
      default:
        return this.employeeDashboard(user.userId);
    }
  }

  private async employeeDashboard(userId: number): Promise<EmployeeDashboard> {
    const { date } = this.clock.now();
    const [record, requests] = await Promise.all([
      this.dashboard.findOwnAttendance(userId, date),
      this.dashboard.countOwnRequestsByStatus(userId),
    ]);
    return {
      role: Role.Employee,
      scope: 'self',
      attendance: {
        status: attendanceStatusOf(record),
        checkInTime: record?.checkInTime ?? null,
        checkOutTime: record?.checkOutTime ?? null,
        // Calculated on check-out (BR-08), so null before it.
        workingHours: record?.checkOutTime
          ? (record.workingHours ?? null)
          : null,
      },
      requests,
    };
  }

  // managerId null means the whole company.
  private async teamDashboard(
    role: TeamDashboard['role'],
    scope: TeamDashboard['scope'],
    managerId: number | null,
  ): Promise<TeamDashboard> {
    const { date } = this.clock.now();
    const [attendance, pending] = await Promise.all([
      this.dashboard.countAttendance(managerId, date),
      this.dashboard.countPending(managerId),
    ]);
    return {
      role,
      scope,
      attendance: {
        ...attendance,
        notCheckedIn:
          attendance.totalEmployees -
          attendance.checkedIn -
          attendance.checkedOut,
      },
      requests: {
        pending: {
          total: pending.leave + pending.loan + pending.permission,
          ...pending,
        },
      },
    };
  }
}
