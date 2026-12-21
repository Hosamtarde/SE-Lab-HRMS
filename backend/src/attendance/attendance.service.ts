import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import {
  AttendanceRecordResponse,
  AttendanceToday,
} from './attendance.types';
import { Clock } from './clock';
import { AttendanceRecord } from './entities/attendance-record.entity';
import {
  AttendanceRepository,
  isDuplicateRecordError,
} from './repositories/attendance.repository';
import { calculateWorkingHours } from './working-hours';

const ALREADY_CHECKED_IN = 'You have already checked in today';
const NOT_CHECKED_IN = 'You must check in before you check out';
const ALREADY_CHECKED_OUT = 'You have already checked out today';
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
}
