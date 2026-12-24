// Date and time helpers of the demo data. Days are YYYY-MM-DD and times
// HH:MM:SS, as stored in the database. Every date of the demo is computed from
// the day the seed runs, so the history always ends today.

const DAY_MS = 24 * 60 * 60 * 1000;

// Friday and Saturday are the weekend (0 is Sunday).
export const WEEKEND_DAYS: readonly number[] = [5, 6];

const pad = (value: number) => String(value).padStart(2, '0');

function parseDay(day: string): number {
  const [year, month, date] = day.split('-').map(Number);
  return Date.UTC(year, month - 1, date);
}

function formatDay(utcMs: number): string {
  const day = new Date(utcMs);
  return `${day.getUTCFullYear()}-${pad(day.getUTCMonth() + 1)}-${pad(day.getUTCDate())}`;
}

// Calculated in UTC, so a change of daylight saving time never skips a day.
export function addDays(day: string, days: number): string {
  return formatDay(parseDay(day) + days * DAY_MS);
}

export function isWorkingDay(day: string): boolean {
  return !WEEKEND_DAYS.includes(new Date(parseDay(day)).getUTCDay());
}

// The working day that is `count` working days after (count > 0) or before
// (count < 0) the given day. Weekends are skipped.
export function shiftWorkingDays(day: string, count: number): string {
  if (!Number.isInteger(count) || count === 0) {
    throw new RangeError('count must be a whole number other than 0');
  }
  const step = Math.sign(count);
  let current = day;
  for (let left = Math.abs(count); left > 0;) {
    current = addDays(current, step);
    if (isWorkingDay(current)) {
      left--;
    }
  }
  return current;
}

// The `count` working days before today, oldest first, and today when it is a
// working day.
export function attendanceDays(today: string, count: number): string[] {
  const days: string[] = [];
  for (let back = count; back >= 1; back--) {
    days.push(shiftWorkingDays(today, -back));
  }
  if (isWorkingDay(today)) {
    days.push(today);
  }
  return days;
}

// The first day (YYYY-MM-01) of the month `months` months before the month of
// the given day.
export function monthStartBefore(day: string, months: number): string {
  const [year, month] = day.split('-').map(Number);
  const index = year * 12 + (month - 1) - months;
  return `${Math.floor(index / 12)}-${pad((index % 12) + 1)}-01`;
}

// The last `count` full months before the month of today, oldest first. The
// current month is never included.
export function lastFullMonths(today: string, count: number): string[] {
  const months: string[] = [];
  for (let back = count; back >= 1; back--) {
    months.push(monthStartBefore(today, back));
  }
  return months;
}

export function minutesOf(time: string): number {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
}

// HH:MM:SS from minutes since midnight and seconds.
export function timeOf(minutes: number, seconds = 0): string {
  if (minutes < 0 || minutes >= 24 * 60 || seconds < 0 || seconds > 59) {
    throw new RangeError(`Invalid time of day: ${minutes} min ${seconds} s`);
  }
  return `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}:${pad(seconds)}`;
}

// A moment in the server's timezone, like the Clock of the application.
export function localDateTime(day: string, time: string): Date {
  const [year, month, date] = day.split('-').map(Number);
  const [hours, minutes, seconds = 0] = time.split(':').map(Number);
  return new Date(year, month - 1, date, hours, minutes, seconds);
}
