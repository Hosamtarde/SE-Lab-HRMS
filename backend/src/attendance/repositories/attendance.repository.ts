import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { AttendanceRecord } from '../entities/attendance-record.entity';

const RECORD_SELECT = {
  attendanceId: true,
  userId: true,
  attendanceDate: true,
  checkInTime: true,
  checkOutTime: true,
};
// Latest first; the id breaks ties between records of the same day.
const LATEST_FIRST = { attendanceId: 'DESC' } as const;

@Injectable()
export class AttendanceRepository {
  constructor(
    @InjectRepository(AttendanceRecord)
    private readonly records: Repository<AttendanceRecord>,
  ) {}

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
      where: { attendanceId: identifiers[0].attendanceId },
    });
  }

  findLatestOfDay(
    userId: number,
    attendanceDate: string,
  ): Promise<AttendanceRecord | null> {
    return this.records.findOne({
      select: RECORD_SELECT,
      where: { userId, attendanceDate },
      order: LATEST_FIRST,
    });
  }

  findLatestOpenOfDay(
    userId: number,
    attendanceDate: string,
  ): Promise<AttendanceRecord | null> {
    return this.records.findOne({
      select: RECORD_SELECT,
      where: { userId, attendanceDate, checkOutTime: IsNull() },
      order: LATEST_FIRST,
    });
  }

  // Writes the time only while the record has none, so two calls at the same
  // time cannot both succeed. Returns false when nothing was written.
  async setCheckOut(attendanceId: number, checkOutTime: string): Promise<boolean> {
    const result = await this.records.update(
      { attendanceId, checkOutTime: IsNull() },
      { checkOutTime },
    );
    return (result.affected ?? 0) > 0;
  }
}
