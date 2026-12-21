// The answer of POST /api/attendance/check-in and /check-out, and of
// GET /api/attendance/today when the user has a record today.
// Times are HH:MM:SS in the server's timezone. workingHours is calculated by
// the server on check-out, in decimal hours (7.5 is 7 h 30 min), and is null
// until then.
export interface AttendanceRecord {
  attendanceId: number;
  attendanceDate: string;
  checkInTime: string | null;
  checkOutTime: string | null;
  workingHours: number | null;
}

// GET /api/attendance/today when the user has no record today.
export interface NoAttendanceToday {
  attendanceDate: string;
  checkInTime: null;
  checkOutTime: null;
  workingHours: null;
}

export type AttendanceToday = AttendanceRecord | NoAttendanceToday;
