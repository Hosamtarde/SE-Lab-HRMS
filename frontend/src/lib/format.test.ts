import { describe, expect, it } from 'vitest';
import { formatWorkingHours, greetingFor, longDate, shortTime, todayLabel } from './format';

describe('format helpers', () => {
  it('shortens a server time to hours and minutes', () => {
    expect(shortTime('08:05:30')).toBe('08:05');
  });

  it.each([
    [0.75, '45 min'],
    [7.5, '7 h 30 min'],
    [8, '8 h 0 min'],
  ])('shows %s hours as "%s"', (hours, expected) => {
    expect(formatWorkingHours(hours)).toBe(expected);
  });

  it('reads a server date as a local day', () => {
    expect(longDate('2026-03-15')).toMatch(/^Sunday,? 15 March 2026$/);
  });

  it.each([
    [8, 'Good morning'],
    [13, 'Good afternoon'],
    [20, 'Good evening'],
  ])('greets at %s:00 with "%s"', (hour, expected) => {
    expect(greetingFor(new Date(2026, 11, 23, hour))).toBe(expected);
  });

  it('names the day for the dashboard banner', () => {
    expect(todayLabel(new Date(2026, 11, 23, 9))).toMatch(/^Wednesday,? 23 December 2026$/);
  });
});
