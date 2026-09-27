/**
 * How the civic votes section says numbers and time (Intl only, never a
 * hand-built format). Pure; the locale is an argument.
 */

import type { Locale } from '@/lib/i18n';
import { hoursLeft } from './pressure';

const HOUR_MS = 3_600_000;

export type TimeUnit = 'minute' | 'hour' | 'day';

/** The time left as one unit a resident reads at a glance, rounded up. */
export function timeLeftOf(endDate: string, now: number): { value: number; unit: TimeUnit } | null {
  const hours = hoursLeft(endDate, now);
  if (hours === null) return null;
  if (hours < 1) return { value: Math.max(1, Math.ceil(hours * 60)), unit: 'minute' };
  if (hours < 48) return { value: Math.ceil(hours), unit: 'hour' };
  return { value: Math.ceil(hours / 24), unit: 'day' };
}

/** "in 4 days" / "בעוד 4 ימים". */
export function formatTimeLeft(endDate: string, now: number, locale: Locale): string | null {
  const left = timeLeftOf(endDate, now);
  if (!left) return null;
  return new Intl.RelativeTimeFormat(locale, { numeric: 'always' }).format(left.value, left.unit);
}

/** "3 days ago" / "לפני 3 ימים" - when a count was observed. */
export function formatAgo(iso: string, now: number, locale: Locale): string | null {
  const at = Date.parse(iso);
  if (!Number.isFinite(at)) return null;
  const hours = Math.max(0, (now - at) / HOUR_MS);
  const format = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
  return hours < 48
    ? format.format(-Math.max(1, Math.round(hours)), 'hour')
    : format.format(-Math.round(hours / 24), 'day');
}

export const formatCount = (value: number, locale: Locale): string =>
  new Intl.NumberFormat(locale).format(value);
