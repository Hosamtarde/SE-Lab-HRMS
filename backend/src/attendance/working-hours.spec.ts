import {
  calculateWorkingHours,
  workingHoursTransformer,
} from './working-hours';

describe('calculateWorkingHours', () => {
  it.each([
    ['08:00:00', '16:00:00', 8],
    ['00:00:00', '23:00:00', 23],
  ])('gives whole hours from %s to %s', (checkIn, checkOut, hours) => {
    expect(calculateWorkingHours(checkIn, checkOut)).toBe(hours);
  });

  it.each([
    ['08:00:00', '15:30:00', 7.5],
    ['08:00:00', '08:45:00', 0.75],
    ['09:00:00', '09:06:00', 0.1],
    ['08:15:00', '17:00:00', 8.75],
  ])('counts the minutes from %s to %s', (checkIn, checkOut, hours) => {
    expect(calculateWorkingHours(checkIn, checkOut)).toBe(hours);
  });

  it.each([
    // 7 h 32 min = 7.5333... hours
    ['08:00:00', '15:32:00', 7.53],
    // 7 h 20 min = 7.3333... hours
    ['08:00:00', '15:20:00', 7.33],
    // 8 h 15 min 10 s = 8.2527... hours
    ['08:30:00', '16:45:10', 8.25],
    // 1 h 40 min = 1.6666... hours
    ['10:00:00', '11:40:00', 1.67],
    // 18 s is half a hundredth and rounds up
    ['08:00:00', '08:00:18', 0.01],
  ])('rounds %s to %s to 2 decimals', (checkIn, checkOut, hours) => {
    const result = calculateWorkingHours(checkIn, checkOut);

    expect(result).toBe(hours);
    expect(String(result)).toMatch(/^\d+(\.\d{1,2})?$/);
  });

  it.each([
    ['08:00:00', '08:00:01', 0],
    ['08:00:00', '08:00:17', 0],
    ['08:00:00', '08:01:00', 0.02],
  ])('handles a very short shift from %s to %s', (checkIn, checkOut, hours) => {
    expect(calculateWorkingHours(checkIn, checkOut)).toBe(hours);
  });

  it('handles a shift of several hours', () => {
    expect(calculateWorkingHours('06:12:30', '19:47:45')).toBe(13.59);
  });

  it.each([
    ['08:00:00', '08:00:00'],
    ['15:30:00', '08:00:00'],
    ['08:00:01', '08:00:00'],
  ])(
    'rejects a check-out at %s not after the check-in at %s',
    (checkIn, checkOut) => {
      expect(() => calculateWorkingHours(checkIn, checkOut)).toThrow(
        new RangeError(
          'The check-out time must be later than the check-in time',
        ),
      );
    },
  );

  it.each([
    ['8:00', '15:30:00'],
    ['08:00:00', '24:00:00'],
    ['08:00:00', '15:60:00'],
    ['', '15:30:00'],
    ['08:00:00', 'later'],
  ])('rejects the invalid times %j and %j', (checkIn, checkOut) => {
    expect(() => calculateWorkingHours(checkIn, checkOut)).toThrow(RangeError);
  });
});

describe('workingHoursTransformer', () => {
  it('reads the DECIMAL string of the driver as a number', () => {
    expect(workingHoursTransformer.from('7.50')).toBe(7.5);
    expect(workingHoursTransformer.from('0.00')).toBe(0);
  });

  it('keeps null', () => {
    expect(workingHoursTransformer.from(null)).toBeNull();
    expect(workingHoursTransformer.to(null)).toBeNull();
  });

  it('writes the number as it is', () => {
    expect(workingHoursTransformer.to(7.53)).toBe(7.53);
  });
});
