import { ValueTransformer } from 'typeorm';

const TIME = /^([01]\d|2[0-3]):([0-5]\d):([0-5]\d)$/;

function toSeconds(time: string): number {
  const match = TIME.exec(time);
  if (!match) {
    throw new RangeError(`Invalid time "${time}", expected HH:MM:SS`);
  }
  const [, hours, minutes, seconds] = match;
  return Number(hours) * 3600 + Number(minutes) * 60 + Number(seconds);
}

// BR-08: the working hours of one day, from the check-in and check-out times
// (HH:MM:SS of the same day), in hours rounded to 2 decimals.
// Example: 08:00:00 to 15:30:00 gives 7.5.
export function calculateWorkingHours(
  checkIn: string,
  checkOut: string,
): number {
  const worked = toSeconds(checkOut) - toSeconds(checkIn);
  if (worked <= 0) {
    throw new RangeError(
      'The check-out time must be later than the check-in time',
    );
  }
  // One hundredth of an hour is 36 seconds; rounding whole hundredths keeps
  // the result free of floating point noise.
  return Math.round(worked / 36) / 100;
}

// The MySQL driver returns DECIMAL values as strings; the entity reads
// working_hours as a number.
export const workingHoursTransformer: ValueTransformer = {
  to: (value: number | null | undefined) => value,
  from: (value: string | null) => (value === null ? null : Number(value)),
};
