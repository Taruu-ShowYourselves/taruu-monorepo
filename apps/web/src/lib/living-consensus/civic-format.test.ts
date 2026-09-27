import { describe, expect, it } from 'vitest';
import { formatCount, formatTimeLeft, timeLeftOf } from './civic-format';

const NOW = Date.parse('2026-09-28T00:00:00.000Z');
const at = (hours: number) => new Date(NOW + hours * 3_600_000).toISOString();

describe('civic format', () => {
  it('reads time left in the largest honest unit, rounded up', () => {
    expect(timeLeftOf(at(0.2), NOW)).toEqual({ value: 12, unit: 'minute' });
    expect(timeLeftOf(at(5.1), NOW)).toEqual({ value: 6, unit: 'hour' });
    expect(timeLeftOf(at(100), NOW)).toEqual({ value: 5, unit: 'day' });
    expect(timeLeftOf('never', NOW)).toBeNull();
  });

  it('formats through Intl in the page locale', () => {
    expect(formatTimeLeft(at(100), NOW, 'en')).toBe('in 5 days');
    expect(formatTimeLeft(at(100), NOW, 'he')).toContain('5');
    expect(formatCount(1234, 'en')).toBe('1,234');
  });
});
