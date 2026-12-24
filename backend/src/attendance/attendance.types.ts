// The answer of check-in, check-out and GET /api/attendance/today.
// workingHours is calculated by the server on check-out (BR-08) and is null
// until then.
export interface AttendanceRecordResponse {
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

export type AttendanceToday = AttendanceRecordResponse | NoAttendanceToday;

export type TeamAttendanceStatus =
  'not_checked_in' | 'checked_in' | 'checked_out';

// One employee in GET /api/attendance, with or without a record that day.
export interface TeamAttendanceItem {
  userId: number;
  fullName: string;
  departmentName: string;
  checkInTime: string | null;
  checkOutTime: string | null;
  workingHours: number | null;
  status: TeamAttendanceStatus;
}
