import {
  addDays,
  attendanceDays,
  isWorkingDay,
  lastFullMonths,
  localDateTime,
  minutesOf,
  monthStartBefore,
  shiftWorkingDays,
  timeOf,
} from './demo-calendar';

// 2026-12-24 is a Thursday, 2026-12-25 a Friday and 2026-12-26 a Saturday.
describe('demo calendar', () => {
  it('adds days across months, years and daylight saving changes', () => {
    expect(addDays('2026-12-24', 1)).toBe('2026-12-25');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2027-03-01', -1)).toBe('2027-02-28');
    expect(addDays('2028-03-01', -1)).toBe('2028-02-29');
    expect(addDays('2026-03-27', 3)).toBe('2026-03-30');
    expect(addDays('2026-10-24', 7)).toBe('2026-10-31');
  });

  it('treats Friday and Saturday as the weekend', () => {
    expect(isWorkingDay('2026-12-24')).toBe(true);
    expect(isWorkingDay('2026-12-25')).toBe(false);
    expect(isWorkingDay('2026-12-26')).toBe(false);
    expect(isWorkingDay('2026-12-27')).toBe(true);
  });

  it('moves by working days and skips the weekend', () => {
    expect(shiftWorkingDays('2026-12-24', 1)).toBe('2026-12-27');
    expect(shiftWorkingDays('2026-12-27', -1)).toBe('2026-12-24');
    expect(shiftWorkingDays('2026-12-24', -5)).toBe('2026-12-17');
    expect(shiftWorkingDays('2026-12-26', 1)).toBe('2026-12-27');
    expect(shiftWorkingDays('2026-12-26', -1)).toBe('2026-12-24');
    expect(() => shiftWorkingDays('2026-12-24', 0)).toThrow(RangeError);
    expect(() => shiftWorkingDays('2026-12-24', 1.5)).toThrow(RangeError);
  });

  it('lists the working days of the attendance history, today last', () => {
    const days = attendanceDays('2026-12-24', 14);
    expect(days).toHaveLength(15);
    expect(days[0]).toBe('2026-12-06');
    expect(days[days.length - 1]).toBe('2026-12-24');
    expect(days.every(isWorkingDay)).toBe(true);
    expect([...days].sort()).toEqual(days);
    expect(new Set(days).size).toBe(days.length);
  });

  it('leaves today out of the history on a weekend', () => {
    const days = attendanceDays('2026-12-25', 14);
    expect(days).toHaveLength(14);
    expect(days[days.length - 1]).toBe('2026-12-24');
  });

  it('gives the last full months before the current one', () => {
    expect(lastFullMonths('2026-12-24', 3)).toEqual([
      '2026-09-01',
      '2026-10-01',
      '2026-11-01',
    ]);
    expect(lastFullMonths('2027-02-01', 3)).toEqual([
      '2026-11-01',
      '2026-12-01',
      '2027-01-01',
    ]);
    expect(monthStartBefore('2026-12-24', 36)).toBe('2023-12-01');
    expect(monthStartBefore('2026-01-31', 1)).toBe('2025-12-01');
  });

  it('converts times of day', () => {
    expect(timeOf(8 * 60 + 5, 9)).toBe('08:05:09');
    expect(timeOf(0)).toBe('00:00:00');
    expect(minutesOf('16:30:00')).toBe(990);
    expect(minutesOf('07:48')).toBe(468);
    expect(() => timeOf(24 * 60)).toThrow(RangeError);
    expect(() => timeOf(-1)).toThrow(RangeError);
    expect(() => timeOf(60, 60)).toThrow(RangeError);
  });

  it('builds a moment in the server timezone', () => {
    const moment = localDateTime('2026-12-24', '09:30:15');
    expect([
      moment.getFullYear(),
      moment.getMonth(),
      moment.getDate(),
      moment.getHours(),
      moment.getMinutes(),
      moment.getSeconds(),
    ]).toEqual([2026, 11, 24, 9, 30, 15]);
    expect(localDateTime('2026-12-24', '09:30').getSeconds()).toBe(0);
  });
});
