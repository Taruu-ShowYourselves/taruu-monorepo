'use client';

import Link from 'next/link';
import { MONEY_COPY } from '@sync/civic/press/Money.copy';
import { useCartCount } from '@/stores/merchCartStore';
import type { Locale } from '@/lib/i18n';
import { useHydrated } from '@/hooks/useHydrated';
import styles from './CartLink.module.css';

interface CartLinkProps {
  /** Locale-prefixed href to the cart page. */
  href: string;
  locale?: Locale;
}

/**
 * The cart as a pill: its label and the live item count. The count prints
 * once the persisted cart has hydrated; until then the badge stands empty, so
 * the server render and the first client render agree.
 */
export function CartLink({ href, locale = 'he' }: CartLinkProps) {
  const count = useCartCount();
  const hydrated = useHydrated();

  return (
    <Link href={href} className={styles.cart}>
      <span aria-hidden className={styles.glyph} />
      <span>{MONEY_COPY[locale].store.cartLabel}</span>
      <span className={styles.count} data-pending={hydrated ? undefined : ''}>
        {hydrated ? count : null}
      </span>
    </Link>
  );
}
