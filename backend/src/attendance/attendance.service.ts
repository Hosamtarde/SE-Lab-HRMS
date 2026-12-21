import { BadRequestException, Injectable } from '@nestjs/common';
import {
  AttendanceRecordResponse,
  AttendanceToday,
} from './attendance.types';
import { Clock } from './clock';
import { AttendanceRecord } from './entities/attendance-record.entity';
import { AttendanceRepository } from './repositories/attendance.repository';

const NOT_CHECKED_IN = 'You must check in before you check out';
const ALREADY_CHECKED_OUT = 'You have already checked out today';
const CHECK_OUT_NOT_LATER =
  'The check-out time must be later than the check-in time';

function toResponse({
  attendanceId,
  attendanceDate,
  checkInTime,
  checkOutTime,
}: AttendanceRecord): AttendanceRecordResponse {
  return { attendanceId, attendanceDate, checkInTime, checkOutTime };
}

// The date and the times always come from the server clock, and the user
// always comes from the token.
@Injectable()
export class AttendanceService {
  constructor(
    private readonly attendance: AttendanceRepository,
    private readonly clock: Clock,
  ) {}

  async checkIn(userId: number): Promise<AttendanceRecordResponse> {
    const { date, time } = this.clock.now();
    const record = await this.attendance.createCheckIn(userId, date, time);
    return toResponse(record);
  }

  // BR-07: only after a check-in today, and later than the check-in time.
  async checkOut(userId: number): Promise<AttendanceRecordResponse> {
    const { date, time } = this.clock.now();
    const open = await this.attendance.findLatestOpenOfDay(userId, date);
    if (!open) {
      const latest = await this.attendance.findLatestOfDay(userId, date);
      throw new BadRequestException(
        latest ? ALREADY_CHECKED_OUT : NOT_CHECKED_IN,
      );
    }
    // HH:MM:SS strings of one day compare correctly as text.
    if (!open.checkInTime || time <= open.checkInTime) {
      throw new BadRequestException(CHECK_OUT_NOT_LATER);
    }

    const written = await this.attendance.setCheckOut(open.attendanceId, time);
    if (!written) {
      throw new BadRequestException(ALREADY_CHECKED_OUT);
    }
    return toResponse({ ...open, checkOutTime: time });
  }

  async findToday(userId: number): Promise<AttendanceToday> {
    const { date } = this.clock.now();
    const latest = await this.attendance.findLatestOfDay(userId, date);
    if (!latest) {
      return { attendanceDate: date, checkInTime: null, checkOutTime: null };
    }
    return toResponse(latest);
  }
}
