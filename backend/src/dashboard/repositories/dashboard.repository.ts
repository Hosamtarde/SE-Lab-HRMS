import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ObjectLiteral, Repository, SelectQueryBuilder } from 'typeorm';
import { AttendanceRecord } from '../../attendance/entities/attendance-record.entity';
import { RequestStatus } from '../../common/enums/request-status.enum';
import { EmployeeProfile } from '../../employees/entities/employee-profile.entity';
import { User } from '../../employees/entities/user.entity';
import { LeaveRequest } from '../../requests/entities/leave-request.entity';
import { LoanRequest } from '../../requests/entities/loan-request.entity';
import { PermissionRequest } from '../../requests/entities/permission-request.entity';
import {
  AttendanceCounts,
  OwnAttendanceRecord,
  PendingCounts,
  RequestStatusCounts,
} from '../dashboard.types';

// Keeps only the team of a manager: the employees whose manager_id is the
// manager, without the manager. Without a managerId the query is not changed
// (the whole company). employeeAlias is the alias of the users table.
function onlyTeamOf<T extends ObjectLiteral>(
  query: SelectQueryBuilder<T>,
  employeeAlias: string,
  managerId: number | null,
): SelectQueryBuilder<T> {
  if (managerId === null) {
    return query;
  }
  return query
    .innerJoin(
      EmployeeProfile,
      'profile',
      `profile.user_id = ${employeeAlias}.user_id`,
    )
    .andWhere('profile.manager_id = :managerId', { managerId })
    .andWhere(`${employeeAlias}.user_id <> :managerId`, { managerId });
}

// The dashboard only counts: every number is a COUNT or SUM in the database,
// no table is read into memory. Only the entities of the other modules are
// used, never their modules' services.
@Injectable()
export class DashboardRepository {
  constructor(
    @InjectRepository(User)
    private readonly users: Repository<User>,
    @InjectRepository(AttendanceRecord)
    private readonly attendance: Repository<AttendanceRecord>,
    @InjectRepository(LeaveRequest)
    private readonly leaveRequests: Repository<LeaveRequest>,
    @InjectRepository(LoanRequest)
    private readonly loanRequests: Repository<LoanRequest>,
    @InjectRepository(PermissionRequest)
    private readonly permissionRequests: Repository<PermissionRequest>,
  ) {}

  // The record of one user on one day, or null. BR-06 allows at most one.
  findOwnAttendance(
    userId: number,
    attendanceDate: string,
  ): Promise<OwnAttendanceRecord | null> {
    return this.attendance.findOne({
      select: { checkInTime: true, checkOutTime: true, workingHours: true },
      where: { userId, attendanceDate },
    });
  }

  // The own requests of one user per status, over the three request tables.
  async countOwnRequestsByStatus(userId: number): Promise<RequestStatusCounts> {
    const rows = await Promise.all(
      [this.leaveRequests, this.loanRequests, this.permissionRequests].map(
        (requests: Repository<ObjectLiteral>) =>
          requests
            .createQueryBuilder('request')
            .select('request.request_status', 'status')
            .addSelect('COUNT(*)', 'count')
            .where('request.user_id = :userId', { userId })
            .groupBy('request.request_status')
            .getRawMany<{ status: RequestStatus; count: string }>(),
      ),
    );
    const counts: RequestStatusCounts = {
      pending: 0,
      approved: 0,
      rejected: 0,
    };
    const keys: Record<RequestStatus, keyof RequestStatusCounts> = {
      [RequestStatus.Pending]: 'pending',
      [RequestStatus.Approved]: 'approved',
      [RequestStatus.Rejected]: 'rejected',
    };
    for (const { status, count } of rows.flat()) {
      const key = keys[status];
      if (key) {
        counts[key] += Number(count);
      }
    }
    return counts;
  }

  // The active employees of a manager's team (managerId) or of the whole
  // company (null), and how many of them checked in and out on the day.
  async countAttendance(
    managerId: number | null,
    attendanceDate: string,
  ): Promise<AttendanceCounts> {
    const query = this.users
      .createQueryBuilder('employee')
      .leftJoin(
        AttendanceRecord,
        'record',
        'record.user_id = employee.user_id AND record.attendance_date = :attendanceDate',
        { attendanceDate },
      )
      .select('COUNT(*)', 'totalEmployees')
      .addSelect(
        'COALESCE(SUM(record.check_in_time IS NOT NULL AND record.check_out_time IS NULL), 0)',
        'checkedIn',
      )
      .addSelect(
        'COALESCE(SUM(record.check_out_time IS NOT NULL), 0)',
        'checkedOut',
      )
      .where('employee.status = :active', { active: true });
    const raw = await onlyTeamOf(query, 'employee', managerId).getRawOne<{
      totalEmployees: string;
      checkedIn: string;
      checkedOut: string;
    }>();
    return {
      totalEmployees: Number(raw?.totalEmployees ?? 0),
      checkedIn: Number(raw?.checkedIn ?? 0),
      checkedOut: Number(raw?.checkedOut ?? 0),
    };
  }

  // The Pending requests of the active employees of a manager's team
  // (managerId) or of the whole company (null), per request type.
  async countPending(managerId: number | null): Promise<PendingCounts> {
    const countOf = (requests: Repository<ObjectLiteral>) =>
      onlyTeamOf(
        requests
          .createQueryBuilder('request')
          .innerJoin(User, 'employee', 'employee.user_id = request.user_id')
          .where('request.request_status = :pending', {
            pending: RequestStatus.Pending,
          })
          .andWhere('employee.status = :active', { active: true }),
        'employee',
        managerId,
      ).getCount();
    const [leave, loan, permission] = await Promise.all([
      countOf(this.leaveRequests),
      countOf(this.loanRequests),
      countOf(this.permissionRequests),
    ]);
    return { leave, loan, permission };
  }
}
