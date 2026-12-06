import { describe, expect, it } from 'vitest';
import {
  agree,
  countOf,
  formatCivicDate,
  formatCivicClock,
  formatCivicDay,
  formatCivicDateline,
  formatCivicTime,
  formatRelative,
  figureRuns,
  formatCount,
  formatTimeLeft,
  timeLeftOf,
  unitWord,
} from './civic-format';

const NOW = Date.parse('2026-09-28T00:00:00.000Z');
const at = (hours: number) => new Date(NOW + hours * 3_600_000).toISOString();

describe('civic format', () => {
  it('names a moment on the civic clock, whatever the device zone', () => {
    // 19:00 UTC on 28 September is 22:00 in Jerusalem (IDT, UTC+3).
    expect(formatCivicDate('2026-09-28T19:00:00.000Z', 'en')).toMatch(/28.*2026.*10:00\s?PM/);
    expect(formatCivicDate('2026-09-28T19:00:00.000Z', 'he')).toMatch(/22:00/);
    expect(formatCivicDate('never', 'he')).toBeNull();
  });

  it('names the day in the town, not on the device', () => {
    // 22:30 UTC on 28 September is already 29 September in Jerusalem.
    expect(formatCivicDay('2026-09-28T22:30:00.000Z', 'en')).toMatch(/29.*2026/);
    expect(formatCivicDay('2026-09-28T22:30:00.000Z', 'en')).not.toMatch(/:/);
    expect(formatCivicDay('never', 'en')).toBeNull();
  });

  it('says a dual once, without the number Intl appends to it', () => {
    expect(formatRelative(-2, 'hour', 'he', 'auto')).toBe('לפני שעתיים');
    expect(formatRelative(2, 'day', 'he', 'always')).toBe('בעוד יומיים');
    expect(formatRelative(-4, 'hour', 'he', 'auto')).toBe('לפני 4 שעות');
    expect(formatRelative(-1, 'day', 'he', 'auto')).toBe('אתמול');
    expect(formatRelative(-2, 'hour', 'en', 'auto')).toBe('2 hours ago');
  });

  it('says the hour a reading was taken on the civic clock, whatever the device zone', () => {
    expect(formatCivicTime('2026-10-07T21:39:00.000Z', 'he')).toBe('0:39');
    expect(formatCivicTime('never', 'he')).toBeNull();
  });

  it('prints the dateline on the civic clock, a late UTC evening already the next day in town', () => {
    // 21:39 UTC on Wednesday 7 October is 00:39 on Thursday 8 October in Israel.
    expect(formatCivicDateline('2026-10-07T21:39:00.000Z', 'he')).toBe('יום חמישי · 08.10.26');
    expect(formatCivicDateline('2026-10-07T21:39:00.000Z', 'en')).toBe('Thursday · 08.10.26');
    expect(formatCivicDateline('never', 'en')).toBeNull();
  });

  it('runs the civic clock to the second, on a 24-hour face, whatever the device zone', () => {
    expect(formatCivicClock(Date.parse('2026-10-07T21:39:05.000Z'), 'he')).toBe('00:39:05');
    expect(formatCivicClock(Date.parse('2026-10-08T10:04:59.900Z'), 'en')).toBe('13:04:59');
  });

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

  it('picks the form that agrees with the count, by Intl.PluralRules', () => {
    const forms = (count: { text: string }) => ({ one: 'תושב אחד', other: `${count.text} תושבים` });
    const one = countOf(1, 'he');
    const many = countOf(1234, 'he');
    expect(agree('he', one, forms(one))).toBe('תושב אחד');
    expect(agree('he', many, forms(many))).toBe('1,234 תושבים');
    // Hebrew's dual falls back to `other` when a form does not give it.
    const two = countOf(2, 'he');
    expect(agree('he', two, forms(two))).toBe('2 תושבים');
  });

  it("spells a unit's word as Intl does, agreeing with the value", () => {
    expect(unitWord(28, 'hour', 'en')).toBe('hours');
    expect(unitWord(1, 'day', 'en')).toBe('day');
    expect(unitWord(28, 'hour', 'he')).toBe('שעות');
    // The Hebrew dual fuses its number ("שעתיים"); beside digits it is the plural word.
    expect(unitWord(2, 'hour', 'he')).toBe('שעות');
    expect(unitWord(2, 'minute', 'he')).toBe('דקות');
    expect(unitWord(2, 'day', 'he')).toBe('ימים');
  });
});

describe('figureRuns (docs/HOME_SPOTLIGHT.md §4)', () => {
  it('splits a headline into its figures and the words around them, in order', () => {
    expect(figureRuns('השבוע נשמעו 1,234 נושאים מ־12 ערים.')).toEqual([
      { text: 'השבוע נשמעו ', figure: false },
      { text: '1,234', figure: true },
      { text: ' נושאים מ־', figure: false },
      { text: '12', figure: true },
      { text: ' ערים.', figure: false },
    ]);
  });

  it('keeps a share with its sign and a count as formatCount groups it', () => {
    expect(figureRuns(`${formatCount(1234567, 'en')} votes, 41.5% for`)).toEqual([
      { text: '1,234,567', figure: true },
      { text: ' votes, ', figure: false },
      { text: '41.5%', figure: true },
      { text: ' for', figure: false },
    ]);
  });

  it('prints a line with no figure as one run of words, and nothing as nothing', () => {
    expect(figureRuns('הצבעה אחת פתוחה עכשיו')).toEqual([
      { text: 'הצבעה אחת פתוחה עכשיו', figure: false },
    ]);
    expect(figureRuns('')).toEqual([]);
  });
});
