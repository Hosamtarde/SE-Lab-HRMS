// The answer of POST /api/attendance/check-in and /check-out, and of
// GET /api/attendance/today when the user has a record today.
// Times are HH:MM:SS in the server's timezone.
export interface AttendanceRecord {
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

export type AttendanceToday = AttendanceRecord | NoAttendanceToday;
