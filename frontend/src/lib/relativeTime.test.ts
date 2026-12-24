import { describe, expect, it } from 'vitest';
import { relativeTime } from './relativeTime';

const now = new Date('2026-12-23T12:00:00.000Z');

describe('relativeTime', () => {
  it.each([
    ['2026-12-23T11:59:30.000Z', 'just now'],
    ['2026-12-23T11:55:00.000Z', '5 minutes ago'],
    ['2026-12-23T09:00:00.000Z', '3 hours ago'],
    ['2026-12-22T11:00:00.000Z', 'yesterday'],
    ['2026-12-19T12:00:00.000Z', '4 days ago'],
    ['2026-12-01T12:00:00.000Z', '1 Dec 2026'],
    ['2026-12-24T12:00:00.000Z', '24 Dec 2026'],
  ])('shows %s as "%s"', (iso, expected) => {
    expect(relativeTime(iso, now)).toBe(expected);
  });

  it('uses the current time by default', () => {
    expect(relativeTime(new Date().toISOString())).toBe('just now');
  });
});
