import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, QueryFailedError, Repository } from 'typeorm';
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

@Injectable()
export class AttendanceRepository {
  constructor(
    @InjectRepository(AttendanceRecord)
    private readonly records: Repository<AttendanceRecord>,
  ) {}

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
