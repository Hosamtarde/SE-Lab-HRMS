import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AuthenticatedUser } from '../auth/auth.types';
import { Role } from '../common/enums/role.enum';
import {
  AttendanceRecordResponse,
  AttendanceToday,
  TeamAttendanceItem,
  TeamAttendanceStatus,
} from './attendance.types';
import { Clock } from './clock';
import { AttendanceRecord } from './entities/attendance-record.entity';
import {
  AttendanceRepository,
  isDuplicateRecordError,
  TeamAttendanceRow,
} from './repositories/attendance.repository';
import { calculateWorkingHours } from './working-hours';
import { TeamAttendanceQueryDto } from './dto/team-attendance-query.dto';

const ALREADY_CHECKED_IN = 'You have already checked in today';
const NOT_CHECKED_IN = 'You must check in before you check out';
const ALREADY_CHECKED_OUT = 'You have already checked out today';
const EMPLOYEE_NOT_FOUND = 'Employee not found';
const CHECK_OUT_NOT_LATER =
  'The check-out time must be later than the check-in time';

function toResponse({
  attendanceId,
  attendanceDate,
  checkInTime,
  checkOutTime,
  workingHours,
}: AttendanceRecord): AttendanceRecordResponse {
  return {
    attendanceId,
    attendanceDate,
    checkInTime,
    checkOutTime,
    workingHours: workingHours ?? null,
  };
}

function teamStatusOf(row: TeamAttendanceRow): TeamAttendanceStatus {
  if (row.checkOutTime) {
    return 'checked_out';
  }
  return row.checkInTime ? 'checked_in' : 'not_checked_in';
}

function toTeamItem(row: TeamAttendanceRow): TeamAttendanceItem {
  return {
    userId: Number(row.userId),
    fullName: `${row.firstName} ${row.lastName}`,
    departmentName: row.departmentName,
    checkInTime: row.checkInTime,
    checkOutTime: row.checkOutTime,
    workingHours: row.workingHours === null ? null : Number(row.workingHours),
    status: teamStatusOf(row),
  };
}

// The date and the times always come from the server clock, and the user
// always comes from the token.
@Injectable()
export class AttendanceService {
  constructor(
    private readonly attendance: AttendanceRepository,
    private readonly clock: Clock,
  ) {}

  // BR-06: one check-in per user and day.
  async checkIn(userId: number): Promise<AttendanceRecordResponse> {
    const { date, time } = this.clock.now();
    if (await this.attendance.findOfDay(userId, date)) {
      throw new ConflictException(ALREADY_CHECKED_IN);
    }

    try {
      const record = await this.attendance.createCheckIn(userId, date, time);
      return toResponse(record);
    } catch (error) {
      // Another check-in of the same user wrote the record first.
      if (isDuplicateRecordError(error)) {
        throw new ConflictException(ALREADY_CHECKED_IN);
      }
      throw error;
    }
  }

  // BR-06: one check-out per user and day. BR-07: only after a check-in
  // today, and later than the check-in time.
  async checkOut(userId: number): Promise<AttendanceRecordResponse> {
    const { date, time } = this.clock.now();
    const record = await this.attendance.findOfDay(userId, date);
    if (!record) {
      throw new BadRequestException(NOT_CHECKED_IN);
    }
    if (record.checkOutTime) {
      throw new ConflictException(ALREADY_CHECKED_OUT);
    }
    // HH:MM:SS strings of one day compare correctly as text.
    if (!record.checkInTime || time <= record.checkInTime) {
      throw new BadRequestException(CHECK_OUT_NOT_LATER);
    }

    // BR-08: the hours are calculated here, never sent by the client, and
    // saved in the same write as the check-out time.
    const workingHours = calculateWorkingHours(record.checkInTime, time);
    const written = await this.attendance.setCheckOut(
      record.attendanceId,
      time,
      workingHours,
    );
    if (!written) {
      // Another check-out of the same user wrote its time first.
      throw new ConflictException(ALREADY_CHECKED_OUT);
    }
    return toResponse({ ...record, checkOutTime: time, workingHours });
  }

  async findToday(userId: number): Promise<AttendanceToday> {
    const { date } = this.clock.now();
    const record = await this.attendance.findOfDay(userId, date);
    if (!record) {
      return {
        attendanceDate: date,
        checkInTime: null,
        checkOutTime: null,
        workingHours: null,
      };
    }
    return toResponse(record);
  }

  // BR-14: the HR Admin sees every active employee, a Manager only the team.
  // An employee outside that scope answers 404, so their existence is not
  // revealed.
  async findTeam(
    user: AuthenticatedUser,
    query: TeamAttendanceQueryDto,
  ): Promise<TeamAttendanceItem[]> {
    const managerId = user.role === Role.HRAdmin ? null : user.userId;
    const date = query.date ?? this.clock.now().date;
    const rows = await this.attendance.findTeamOfDay(
      managerId,
      date,
      query.userId,
    );
    if (query.userId !== undefined && rows.length === 0) {
      throw new NotFoundException(EMPLOYEE_NOT_FOUND);
    }
    return rows.map(toTeamItem);
  }
}
