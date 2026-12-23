import { ApiProperty } from '@nestjs/swagger';
import {
  AttendanceRecordResponse,
  NoAttendanceToday,
} from '../attendance.types';

// Documentation of the attendance responses; the service still returns the
// interfaces.

export class AttendanceRecordDto implements AttendanceRecordResponse {
  attendanceId: number;
  @ApiProperty({ format: 'date', example: '2026-03-10' })
  attendanceDate: string;
  @ApiProperty({ type: String, nullable: true, example: '08:00:00' })
  checkInTime: string | null;
  @ApiProperty({ type: String, nullable: true, example: '16:30:00' })
  checkOutTime: string | null;
  /** Calculated by the server on check-out (BR-08); null until then */
  @ApiProperty({ type: Number, nullable: true, example: 8.5 })
  workingHours: number | null;
}

// GET /api/attendance/today when there is no record today.
export class NoAttendanceTodayDto implements NoAttendanceToday {
  @ApiProperty({ format: 'date', example: '2026-03-10' })
  attendanceDate: string;
  @ApiProperty({ type: String, nullable: true, enum: [null] })
  checkInTime: null;
  @ApiProperty({ type: String, nullable: true, enum: [null] })
  checkOutTime: null;
  @ApiProperty({ type: Number, nullable: true, enum: [null] })
  workingHours: null;
}
