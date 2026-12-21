// The answer of check-in, check-out and GET /api/attendance/today.
export interface AttendanceRecordResponse {
  attendanceId: number;
  attendanceDate: string;
  checkInTime: string | null;
  checkOutTime: string | null;
}

// GET /api/attendance/today when the user has no record today.
export interface NoAttendanceToday {
  attendanceDate: string;
  checkInTime: null;
  checkOutTime: null;
}

export type AttendanceToday = AttendanceRecordResponse | NoAttendanceToday;
