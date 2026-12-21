import { Injectable } from '@nestjs/common';

// A moment as it is stored in attendance_records: DATE and TIME values.
export interface LocalMoment {
  // YYYY-MM-DD
  date: string;
  // HH:MM:SS
  time: string;
}

const pad = (value: number) => String(value).padStart(2, '0');

// The one place that reads the current date and time. Uses the server's
// timezone (TZ, Asia/Hebron in docker-compose.yml), never the client's.
// Tests replace it to fix the time.
@Injectable()
export class Clock {
  now(): LocalMoment {
    return toLocalMoment(new Date());
  }
}

export function toLocalMoment(moment: Date): LocalMoment {
  return {
    date: `${moment.getFullYear()}-${pad(moment.getMonth() + 1)}-${pad(moment.getDate())}`,
    time: `${pad(moment.getHours())}:${pad(moment.getMinutes())}:${pad(moment.getSeconds())}`,
  };
}
