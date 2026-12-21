import { toLocalMoment } from './clock';

describe('toLocalMoment', () => {
  it('formats the local date and time with leading zeros', () => {
    expect(toLocalMoment(new Date(2026, 0, 5, 7, 3, 9))).toEqual({
      date: '2026-01-05',
      time: '07:03:09',
    });
  });

  it('keeps the local day just before midnight', () => {
    expect(toLocalMoment(new Date(2026, 11, 31, 23, 59, 59))).toEqual({
      date: '2026-12-31',
      time: '23:59:59',
    });
  });
});
