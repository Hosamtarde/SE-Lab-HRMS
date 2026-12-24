import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, QueryFailedError, Repository } from 'typeorm';
import { Department } from '../../employees/entities/department.entity';
import { EmployeeProfile } from '../../employees/entities/employee-profile.entity';
import { User } from '../../employees/entities/user.entity';
import { AttendanceRecord } from '../entities/attendance-record.entity';

const RECORD_SELECT = {
  attendanceId: true,
  userId: true,
  attendanceDate: true,
  checkInTime: true,
  checkOutTime: true,
  workingHours: true,
};

// True for the error MySQL gives when an insert breaks the unique index on
// (user_id, attendance_date), for example when two check-ins run at once.
export function isDuplicateRecordError(error: unknown): boolean {
  return (
    error instanceof QueryFailedError &&
    (error.driverError as { code?: string } | undefined)?.code ===
      'ER_DUP_ENTRY'
  );
}

// One employee in scope and the record of the day, if any.
export interface TeamAttendanceRow {
  userId: number | string;
  firstName: string;
  lastName: string;
  departmentName: string;
  checkInTime: string | null;
  checkOutTime: string | null;
  workingHours: string | null;
}

@Injectable()
export class AttendanceRepository {
  constructor(
    @InjectRepository(AttendanceRecord)
    private readonly records: Repository<AttendanceRecord>,
    @InjectRepository(User)
    private readonly users: Repository<User>,
  ) {}

  // BR-14: the active employees of a manager's team (managerId), or of the
  // whole company (null), each with the record of the day or nulls. The team
  // is the same as on the dashboard: the employees whose manager_id is the
  // manager, without the manager. Ordered by name.
  findTeamOfDay(
    managerId: number | null,
    attendanceDate: string,
    userId?: number,
  ): Promise<TeamAttendanceRow[]> {
    const query = this.users
      .createQueryBuilder('employee')
      .innerJoin(
        EmployeeProfile,
        'profile',
        'profile.user_id = employee.user_id',
      )
      .innerJoin(
        Department,
        'department',
        'department.department_id = profile.department_id',
      )
      .leftJoin(
        AttendanceRecord,
        'record',
        'record.user_id = employee.user_id AND record.attendance_date = :attendanceDate',
        { attendanceDate },
      )
      .select('employee.user_id', 'userId')
      .addSelect('employee.first_name', 'firstName')
      .addSelect('employee.last_name', 'lastName')
      .addSelect('department.department_name', 'departmentName')
      .addSelect('record.check_in_time', 'checkInTime')
      .addSelect('record.check_out_time', 'checkOutTime')
      .addSelect('record.working_hours', 'workingHours')
      .where('employee.status = :active', { active: true });
    if (managerId !== null) {
      query
        .andWhere('profile.manager_id = :managerId', { managerId })
        .andWhere('employee.user_id <> :managerId', { managerId });
    }
    if (userId !== undefined) {
      query.andWhere('employee.user_id = :userId', { userId });
    }
    return query
      .orderBy('employee.first_name', 'ASC')
      .addOrderBy('employee.last_name', 'ASC')
      .addOrderBy('employee.user_id', 'ASC')
      .getRawMany<TeamAttendanceRow>();
  }

  // Throws a duplicate record error (see isDuplicateRecordError) when the
  // user already has a record on that day.
  async createCheckIn(
    userId: number,
    attendanceDate: string,
    checkInTime: string,
  ): Promise<AttendanceRecord> {
    const { identifiers } = await this.records.insert({
      userId,
      attendanceDate,
      checkInTime,
    });
    return this.records.findOneOrFail({
      select: RECORD_SELECT,
      where: { attendanceId: identifiers[0].attendanceId as number },
    });
  }

  // The unique index allows at most one record per user and day.
  findOfDay(
    userId: number,
    attendanceDate: string,
  ): Promise<AttendanceRecord | null> {
    return this.records.findOne({
      select: RECORD_SELECT,
      where: { userId, attendanceDate },
    });
  }

  // Writes the check-out time and the working hours in one update, so a
  // record never has a check-out without hours. Writes only while the record
  // has no check-out, so two calls at the same time cannot both succeed.
  // Returns false when nothing was written.
  async setCheckOut(
    attendanceId: number,
    checkOutTime: string,
    workingHours: number,
  ): Promise<boolean> {
    const result = await this.records.update(
      { attendanceId, checkOutTime: IsNull() },
      { checkOutTime, workingHours },
    );
    return (result.affected ?? 0) > 0;
  }
}
