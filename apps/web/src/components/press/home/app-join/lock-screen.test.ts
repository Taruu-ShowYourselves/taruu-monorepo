import { describe, expect, it } from 'vitest';
import {
  arrivalAfter,
  lockDayOf,
  lockTimeOf,
  minuteOf,
  PHONE,
  phoneStyle,
  screenCorner,
  untilNextMinute,
} from './lock-screen';

describe('the drawn phone', () => {
  it('is taller than wide, its screen corner concentric across the bezel', () => {
    expect(PHONE.aspect).toBeGreaterThan(0);
    expect(PHONE.aspect).toBeLessThan(1);
    expect(screenCorner(PHONE)).toBeGreaterThan(0);
    expect(screenCorner(PHONE)).toBeCloseTo(PHONE.corner - PHONE.bezel, 10);
  });

  it('keeps every measure inside its width', () => {
    for (const share of Object.values(PHONE)) {
      expect(share).toBeGreaterThan(0);
      expect(share).toBeLessThan(1);
    }
    expect(PHONE.islandWidth + 2 * PHONE.corner).toBeLessThan(1);
  });

  it('hands the stylesheet every measure, unitless', () => {
    const style = phoneStyle(PHONE) as Record<string, unknown>;
    expect(Object.keys(style)).toHaveLength(Object.keys(PHONE).length);
    for (const value of Object.values(style)) expect(typeof value).toBe('number');
  });
});

describe("the reader's clock", () => {
  const at = new Date(2026, 11, 24, 15, 5, 42, 300).getTime();

  it('prints the minute a moment falls in, and turns at the next one', () => {
    expect(minuteOf(at)).toBe(new Date(2026, 11, 24, 15, 5).getTime());
    expect(untilNextMinute(at)).toBe(17_700);
    expect(untilNextMinute(minuteOf(at))).toBe(60_000);
  });

  it('says the day and a 24-hour time in the edition', () => {
    expect(lockTimeOf(at, 'he')).toBe('15:05');
    expect(lockTimeOf(at, 'en')).toBe('15:05');
    expect(lockDayOf(at, 'he')).toBe('יום חמישי, 24 בדצמבר');
    expect(lockDayOf(at, 'en')).toBe('Thursday, December 24');
  });
});

describe("the notifications' arrival", () => {
  it('waits out of sight, arrives once in view', () => {
    expect(arrivalAfter('still', false, true)).toBe('waiting');
    expect(arrivalAfter('waiting', false, false)).toBe('waiting');
    expect(arrivalAfter('waiting', true, false)).toBe('arrived');
    expect(arrivalAfter('arrived', false, false)).toBe('arrived');
  });

  it('stays still when the phone is in view at first sight', () => {
    expect(arrivalAfter('still', true, true)).toBe('still');
    expect(arrivalAfter('still', false, false)).toBe('still');
  });
});
