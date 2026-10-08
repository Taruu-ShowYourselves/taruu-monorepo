'use client';

import { BENTO_COPY } from '@sync/civic/press/Bento.copy';
import { MONEY_COPY } from '@sync/civic/press/Money.copy';
import { Skeleton } from '@/components/press/money/Tally';
import { Figure, srOnlyClass } from '@/components/press/bento/parts';
import { Tile } from '@/components/press/bento/Tile';
import { BigFigure, Cta, Kicker, Lede } from '@/components/press/bento/type';
import { useCartCount } from '@/stores/merchCartStore';
import type { Locale } from '@/lib/i18n';
import { useHydrated } from '@/hooks/useHydrated';
import styles from './CartTile.module.css';

interface CartTileProps {
  readonly area: string;
  readonly mark: number;
  readonly href: string;
  readonly locale: Locale;
}

/**
 * The store's one spot tile: the live count of items in the cart and the way
 * to it. The cart rehydrates from localStorage on the client, so the figure
 * waits for the mount and holds a skeleton until then.
 */
export function CartTile({ area, mark, href, locale }: CartTileProps) {
  const t = MONEY_COPY[locale];
  const count = useCartCount();
  const hydrated = useHydrated();

  return (
    <Tile area={area} kind="spot" mark={mark} labelledBy="store-cart" className={styles.tile}>
      <Kicker id="store-cart">{t.store.cartLabel}</Kicker>
      <div className={styles.figure} aria-busy={!hydrated}>
        {hydrated ? (
          <BigFigure>
            <Figure value={count} locale={locale} withheld={BENTO_COPY[locale].withheld} />
          </BigFigure>
        ) : (
          <>
            <Skeleton size="lg" />
            <span className={srOnlyClass}>{t.cart.loadingLabel}</span>
          </>
        )}
        <Lede>{t.store.cartUnit}</Lede>
      </div>
      <Cta href={href} tone="secondary" onward>
        {t.store.cartCta}
      </Cta>
    </Tile>
  );
}
