import { WHATSAPP_FOUNDERS_LINK } from '@sync/shared';
import type { Locale } from '@/lib/i18n';

/**
 * Shared mono-tabular formatters for the money pages: shekels and counts in
 * the edition's own number format (the kit's `Figure` reads the same tags),
 * and signed percentages.
 */

export const WHATSAPP_LINK = WHATSAPP_FOUNDERS_LINK;

/** The Intl tag an edition formats its numbers in. */
export const intlTagOf = (locale: Locale): string => (locale === 'he' ? 'he-IL' : 'en-IL');

export const formatCurrency = (amount: number, locale: Locale = 'he'): string =>
  new Intl.NumberFormat(intlTagOf(locale), {
    style: 'currency',
    currency: 'ILS',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(Number.isFinite(amount) ? amount : 0);

export const formatNumber = (num: number, locale: Locale = 'he'): string =>
  new Intl.NumberFormat(intlTagOf(locale)).format(Number.isFinite(num) ? num : 0);

/**
 * Signed percentage from a decimal change (0.23 → "+23.0%").
 * Sign is explicit so callers can colour red (+) / ink (−).
 */
export const formatPercent = (decimal: number): string => {
  const pct = (Number.isFinite(decimal) ? decimal : 0) * 100;
  const sign = pct >= 0 ? '+' : '';
  return `${sign}${pct.toFixed(1)}%`;
};

/** Truncate a Solana mint/hash for compact mono display. */
export const truncateHash = (hash: string, head = 6, tail = 6): string =>
  hash.length <= head + tail + 1 ? hash : `${hash.slice(0, head)}…${hash.slice(-tail)}`;
