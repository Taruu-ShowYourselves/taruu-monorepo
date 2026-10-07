'use client';

import { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { MONEY_COPY } from '@sync/civic/press/Money.copy';
import { formatCurrency } from '@sync/shared';
import type { MerchOrder } from '@sync/shared';
import { fieldSrcOf } from '@/components/press/bento/field-src';
import { RisoField } from '@/components/press/bento/RisoField';
import { Sheet } from '@/components/press/bento/Sheet';
import { Notch, Tile } from '@/components/press/bento/Tile';
import { Cta, Kicker, Lede, Tag, Title } from '@/components/press/bento/type';
import { Skeleton, Tally, type TallyRow } from '@/components/press/money/Tally';
import { getProductBySlug, localizeProduct } from '@/lib/merch/catalog';
import { useMerchCartStore } from '@/stores/merchCartStore';
import type { Locale } from '@/lib/i18n';
import kit from '@/components/press/bento/Bento.module.css';
import money from '@/components/press/money/Money.module.css';
import styles from './ThankYouView.module.css';
import { localePrefix } from '@/lib/i18n';

interface ThankYouViewProps {
  locale: Locale;
}

/** The plate the confirmation prints: the editors' mug. */
const PLATE_SLUG = 'press-mug';

/**
 * /store/thank-you as one `split` opening (docs/SITE_BENTO.md §5): the mug
 * printed as a riso field, the confirmation, the order's tally and the way
 * back to the store. The cart empties on arrival; a persisted order is read
 * when there is one, and the id alone confirms it otherwise.
 */
export function ThankYouView({ locale }: ThankYouViewProps) {
  const searchParams = useSearchParams();
  const clear = useMerchCartStore((s) => s.clear);
  const t = MONEY_COPY[locale].thankYou;

  const orderId = searchParams.get('order');
  const isMock = searchParams.get('mock') === '1';

  const [order, setOrder] = useState<MerchOrder | null>(null);
  const [loading, setLoading] = useState(!isMock && Boolean(orderId));

  // Order is placed; empty the cart so a refresh/back doesn't re-show it.
  useEffect(() => {
    clear();
  }, [clear]);

  // Fetch the persisted order (skipped for the dev mock flow, which never
  // writes one).
  useEffect(() => {
    if (isMock || !orderId) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/merch/orders/${orderId}`);
        if (res.ok) {
          const data = (await res.json()) as { order: MerchOrder };
          if (!cancelled) setOrder(data.order);
        }
      } catch {
        // Fall through to the id-only confirmation below.
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [orderId, isMock]);

  const rows: TallyRow[] = order
    ? [
        { label: t.orderNo, value: shortId(order.id) },
        { label: t.status, value: t.statuses[order.status], strong: true },
        { label: t.items, value: String(itemCount(order)) },
        { label: t.shipping, value: order.shippingILS === 0 ? t.free : formatCurrency(order.shippingILS) },
        { label: t.total, value: formatCurrency(order.totalILS), strong: true },
      ]
    : [
        { label: t.orderNo, value: orderId ? shortId(orderId) : '-' },
        { label: t.status, value: isMock ? t.mockStatus : t.statuses.paid, strong: true },
      ];

  const plate = getProductBySlug(PLATE_SLUG);
  const plateName = plate ? localizeProduct(plate, locale).name : '';
  const plateSrc = plate?.images[0];

  return (
    <Sheet composition="split" height="opening" label={t.kicker}>
      <Tile area="slab" kind="media" mark={1}>
        {plateSrc ? (
          <RisoField src={fieldSrcOf(plateSrc, plateName)} alt={plateName} className={kit.field} />
        ) : null}
        <Notch corner="bottom-start" mark={2}>
          <Tag dot>{t.kicker}</Tag>
        </Notch>
      </Tile>

      <Tile area="text" kind="paper" mark={3} className={styles.lead}>
        <Title as="h1">
          {t.headline} <span className={money.red}>{t.headlineRed}</span>
        </Title>
        <Lede>{isMock ? t.standfirstMock : t.standfirst}</Lede>
      </Tile>

      <Tile area="a" kind="paper" mark={4} className={styles.receipt} labelledBy="order-receipt">
        <Kicker id="order-receipt">{t.receiptKicker}</Kicker>

        {order && order.items.length > 0 ? (
          <ul className={styles.lines} tabIndex={0} aria-label={t.items}>
            {order.items.map((it) => (
              <li key={`${it.slug}-${it.variantId}`} className={styles.line}>
                <span className={styles.lineName}>
                  {it.name}
                  <span className={styles.lineVariant}>{it.variantLabel}</span>
                </span>
                <span className={styles.lineQty}>×{it.quantity}</span>
                <span className={styles.linePrice}>{formatCurrency(it.unitPriceILS * it.quantity)}</span>
              </li>
            ))}
          </ul>
        ) : null}

        {loading ? (
          <div className={styles.pending} aria-busy="true">
            <Skeleton />
            <Skeleton size="sm" />
            <Skeleton />
          </div>
        ) : (
          <Tally rows={rows} />
        )}

        <p className={styles.footer} role="status">
          {loading ? t.loading : t.footer}
        </p>
      </Tile>

      <Tile area="b" kind="ink" mark={5} className={styles.back}>
        <Cta href={`${localePrefix(locale)}/store`} tone="secondary" onward>
          {t.backCta}
        </Cta>
      </Tile>
    </Sheet>
  );
}

function shortId(id: string): string {
  return `TR-${id.slice(0, 8).toUpperCase()}`;
}

function itemCount(order: MerchOrder): number {
  return order.items.reduce((sum, i) => sum + i.quantity, 0);
}
