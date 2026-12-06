/**
 * How the civic votes section says numbers and time (Intl only, never a
 * hand-built format). Pure; the locale is an argument.
 */

import { CIVIC_TIME_ZONE } from '@sync/shared';
import type { Locale } from '../i18n/config';
import { hoursLeft } from './pressure';

const HOUR_MS = 3_600_000;

export type TimeUnit = 'minute' | 'hour' | 'day';

/** Each unit the section says time in, in ms. */
export const TIME_UNIT_MS: Readonly<Record<TimeUnit, number>> = {
  minute: HOUR_MS / 60,
  hour: HOUR_MS,
  day: 24 * HOUR_MS,
};

/** The finest unit the section says time in: a clock that reprints it ticks on this. */
export const FINEST_TIME_UNIT: TimeUnit = 'minute';

/** The time left as one unit a resident reads at a glance, rounded up. */
export function timeLeftOf(endDate: string, now: number): { value: number; unit: TimeUnit } | null {
  const hours = hoursLeft(endDate, now);
  if (hours === null) return null;
  if (hours < 1) return { value: Math.max(1, Math.ceil(hours * 60)), unit: 'minute' };
  if (hours < 48) return { value: Math.ceil(hours), unit: 'hour' };
  return { value: Math.ceil(hours / 24), unit: 'day' };
}

/**
 * A relative time as Intl writes it, without the number Intl appends in
 * parentheses to a word that already carries it: Hebrew's dual says
 * "לפני שעתיים", and Intl adds "(2)" after it. The parenthesised number is
 * dropped wherever Intl wraps the integer that way; every other form is
 * Intl's own.
 */
export function formatRelative(
  value: number,
  unit: TimeUnit,
  locale: Locale,
  numeric: 'always' | 'auto'
): string {
  const parts = new Intl.RelativeTimeFormat(locale, { numeric }).formatToParts(value, unit);
  const at = parts.findIndex((part) => part.type === 'integer');
  const before = parts[at - 1]?.value ?? '';
  const after = parts[at + 1]?.value ?? '';
  if (at < 0 || !before.trimEnd().endsWith('(') || !after.trimStart().startsWith(')')) {
    return parts.map((part) => part.value).join('');
  }
  return [
    ...parts.slice(0, at - 1).map((part) => part.value),
    before.trimEnd().slice(0, -1),
    after.trimStart().slice(1),
    ...parts.slice(at + 2).map((part) => part.value),
  ]
    .join('')
    .replace(/\s+/g, ' ')
    .trim();
}

/** "in 4 days" / "בעוד 4 ימים". */
export function formatTimeLeft(endDate: string, now: number, locale: Locale): string | null {
  const left = timeLeftOf(endDate, now);
  if (!left) return null;
  return formatRelative(left.value, left.unit, locale, 'always');
}

/**
 * "29 Sept 2026, 18:52" - a moment on the civic clock, whatever the device's
 * zone: a deadline read in a forwarded message or a path must name the day
 * and hour it is in the town.
 */
export function formatCivicDate(iso: string, locale: Locale): string | null {
  const at = Date.parse(iso);
  if (!Number.isFinite(at)) return null;
  return new Intl.DateTimeFormat(locale, {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: CIVIC_TIME_ZONE,
  }).format(at);
}

/** "29 Sept 2026" - the day a moment falls on in the town: a date with no hour worth saying. */
export function formatCivicDay(iso: string, locale: Locale): string | null {
  const at = Date.parse(iso);
  if (!Number.isFinite(at)) return null;
  return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: CIVIC_TIME_ZONE }).format(
    at
  );
}

/**
 * "יום רביעי · 08.10.26" / "Wednesday · 08.10.26" - the paper's dateline: the
 * day a moment falls on in the town, its weekday and its date.
 */
export function formatCivicDateline(iso: string, locale: Locale): string | null {
  const at = Date.parse(iso);
  if (!Number.isFinite(at)) return null;
  const weekday = new Intl.DateTimeFormat(locale, {
    weekday: 'long',
    timeZone: CIVIC_TIME_ZONE,
  }).format(at);
  const date = new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: '2-digit',
    year: '2-digit',
    timeZone: CIVIC_TIME_ZONE,
  })
    .format(at)
    .replace(/\//g, '.');
  return `${weekday} · ${date}`;
}

/** "18:52" - the hour a reading was taken, on the civic clock. */
export function formatCivicTime(iso: string, locale: Locale): string | null {
  const at = Date.parse(iso);
  if (!Number.isFinite(at)) return null;
  return new Intl.DateTimeFormat(locale, { timeStyle: 'short', timeZone: CIVIC_TIME_ZONE }).format(
    at
  );
}

/** The civic clock at `at` (epoch ms), to the second: "04:35:12". */
export function formatCivicClock(at: number, locale: Locale): string {
  return new Intl.DateTimeFormat(locale, {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
    timeZone: CIVIC_TIME_ZONE,
  }).format(at);
}

/** "3 days ago" / "לפני 3 ימים" - when a count was observed. */
export function formatAgo(iso: string, now: number, locale: Locale): string | null {
  const at = Date.parse(iso);
  if (!Number.isFinite(at)) return null;
  const hours = Math.max(0, (now - at) / HOUR_MS);
  return hours < 48
    ? formatRelative(-Math.max(1, Math.round(hours)), 'hour', locale, 'auto')
    : formatRelative(-Math.round(hours / 24), 'day', locale, 'auto');
}

export const formatCount = (value: number, locale: Locale): string =>
  new Intl.NumberFormat(locale).format(value);

/** A number as copy needs it: the value picks the grammatical form, the text prints. */
export interface Count {
  readonly value: number;
  readonly text: string;
}

export const countOf = (value: number, locale: Locale): Count => ({
  value,
  text: formatCount(value, locale),
});

/** A run of copy: a figure (digits as `formatCount` groups them) or the words around it. */
export interface FigureRun {
  readonly text: string;
  readonly figure: boolean;
}

/** Digits with the separators a formatted count or share prints between them, and its sign. */
const FIGURE = /(\d+(?:[.,  ]\d+)*%?)/;

/**
 * A line of copy split into its figures and its words, in order, so a
 * renderer sets each figure in the figure role (tabular digits, the face's
 * figure weight) and the words around it in the line's own type: a headline
 * prints a count as a figure, never as a word on a tinted mark
 * (docs/HOME_SPOTLIGHT.md §4).
 */
export const figureRuns = (text: string): readonly FigureRun[] =>
  text
    .split(FIGURE)
    .map((part, index) => ({ text: part, figure: index % 2 === 1 }))
    .filter((run) => run.text.length > 0);

/** The forms a counted word takes; `other` is the one every locale has. */
export type PluralForms = Partial<Record<Intl.LDMLPluralRule, string>> & {
  readonly other: string;
};

const pluralRules = new Map<Locale, Intl.PluralRules>();
const pluralRulesOf = (locale: Locale): Intl.PluralRules => {
  const cached = pluralRules.get(locale);
  if (cached) return cached;
  const rules = new Intl.PluralRules(locale);
  pluralRules.set(locale, rules);
  return rules;
};

/** The form that agrees with `count` in `locale`, by Intl.PluralRules. */
export const agree = (locale: Locale, count: Count, forms: PluralForms): string =>
  forms[pluralRulesOf(locale).select(count.value)] ?? forms.other;

/**
 * The unit's own word to set beside `value` in digits - "שעות", "day" - as
 * Intl spells it. Some forms fuse the number into the word (Hebrew's dual
 * "שעתיים" carries its own two); beside digits that would say the number
 * twice, so the word is taken from the next value Intl writes with digits.
 * Plural classes cycle within the locale's category count, so the search is
 * bounded by it.
 */
export function unitWord(value: number, unit: TimeUnit, locale: Locale): string {
  const format = new Intl.NumberFormat(locale, { style: 'unit', unit, unitDisplay: 'long' });
  const wordBesideDigits = (n: number): string | null => {
    const parts = format.formatToParts(n);
    if (!parts.some((part) => part.type === 'integer')) return null;
    return parts
      .filter((part) => part.type === 'unit')
      .map((part) => part.value)
      .join('')
      .trim();
  };
  const reach = pluralRulesOf(locale).resolvedOptions().pluralCategories.length;
  for (let n = value; n <= value + reach; n++) {
    const word = wordBesideDigits(n);
    if (word) return word;
  }
  return '';
}
