import { Figure } from '@/components/press/bento/parts';
import type { Locale } from '@/lib/i18n';
import { formatCurrency } from './format';

interface ShekelsProps {
  /** The amount in shekels, or null when no read vouches for one. */
  readonly value: number | null;
  readonly locale: Locale;
  readonly withheld: string;
}

/**
 * An amount in shekels from a real read, or the kit's withheld label when
 * there is none (docs/SITE_BENTO.md §3, `Figure`): a failed or pending read
 * never prints as ₪0.
 */
export function Shekels({ value, locale, withheld }: ShekelsProps) {
  return value === null ? (
    <Figure value={null} locale={locale} withheld={withheld} />
  ) : (
    <span>{formatCurrency(value, locale)}</span>
  );
}
