'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { MONEY_COPY } from '@sync/civic/press/Money.copy';
import { MERCH_MAX_QTY_PER_LINE } from '@sync/shared';
import type { Product } from '@sync/shared';
import { Sheet } from '@/components/press/bento/Sheet';
import { Notch, Tile } from '@/components/press/bento/Tile';
import { Arrow } from '@/components/press/bento/parts';
import { BigFigure, Kicker, Lede, Tag, Title, ctaClass } from '@/components/press/bento/type';
import { PillGroup } from '@/components/press/money/PillGroup';
import { useMerchCartStore } from '@/stores/merchCartStore';
import { localePrefix, type Locale } from '@/lib/i18n';
import { CartLink } from './CartLink';
import { ProductImage } from './ProductImage';
import { QtyStepper } from './QtyStepper';
import { TrustLines } from './TrustLines';
import money from '@/components/press/money/Money.module.css';
import styles from './ProductDetail.module.css';

interface ProductDetailCopy {
  crumb: string;
  categoryLabel: Record<string, string>;
  variantLabel: string;
  addToCart: string;
  added: string;
  addedLink: string;
}

const COPY: Record<Locale, ProductDetailCopy> = {
  he: {
    crumb: '→ חזרה לחנות',
    categoryLabel: {
      apparel: 'הלבשה',
      sticker: 'מדבקות',
      accessory: 'אביזרים',
      print: 'הדפסים',
    },
    variantLabel: 'בחירת גרסה',
    addToCart: 'הוסיפו לעגלה',
    added: 'נוסף ·',
    addedLink: 'לעגלה',
  },
  en: {
    crumb: '← Back to the store',
    categoryLabel: {
      apparel: 'Apparel',
      sticker: 'Stickers',
      accessory: 'Accessories',
      print: 'Prints',
    },
    variantLabel: 'Choose a version',
    addToCart: 'Add to cart',
    added: 'Added ·',
    addedLink: 'to the cart',
  },
};

interface ProductDetailProps {
  product: Product;
  locale: Locale;
}

/**
 * /store/[slug] as one `split` opening (docs/SITE_BENTO.md §5): the name and
 * live price, the real photo of the product, the choice and the add to cart,
 * then the description and the store's promises. DOM order is the phone's
 * reading order: name, photo, buy, words.
 */
export function ProductDetail({ product, locale }: ProductDetailProps) {
  const addItem = useMerchCartStore((s) => s.addItem);
  const t = COPY[locale];
  const m = MONEY_COPY[locale].store;
  const prefix = localePrefix(locale);

  const [variantId, setVariantId] = useState(product.variants[0]?.id ?? '');
  const [qty, setQty] = useState(1);
  const [added, setAdded] = useState(false);

  const variant = useMemo(
    () => product.variants.find((v) => v.id === variantId) ?? product.variants[0],
    [product.variants, variantId]
  );

  const pills = product.variants.map((v) => ({ value: v.id, label: v.label }));
  const category = t.categoryLabel[product.category] ?? product.category;

  const handleAdd = () => {
    if (!variant) return;
    addItem(product, variant, qty);
    setAdded(true);
    window.setTimeout(() => setAdded(false), 2400);
  };

  return (
    <Sheet composition="split" height="opening" label={product.name}>
      <Tile area="a" kind="paper" mark={1} className={styles.head}>
        <nav className={styles.crumbRow}>
          <Link href={`${prefix}/store`} className={styles.crumb}>
            {t.crumb}
          </Link>
          <CartLink href={`${prefix}/store/cart`} locale={locale} />
        </nav>
        <div className={styles.name}>
          <Kicker>{category}</Kicker>
          <Title as="h1">{product.name}</Title>
          <BigFigure className={styles.price}>₪{variant?.priceILS ?? product.basePriceILS}</BigFigure>
        </div>
      </Tile>

      <Tile area="slab" kind="media" mark={2}>
        <ProductImage
          src={product.images[0] ?? ''}
          alt={product.name}
          name={product.name}
          size="fill"
          priority
        />
        <Notch corner="bottom-start" mark={3}>
          <Tag dot>
            {category} · {m.printTag}
          </Tag>
        </Notch>
      </Tile>

      <Tile area="b" kind="paper" mark={4} className={styles.buy}>
        {pills.length > 1 ? (
          <div className={styles.control}>
            <Kicker as="span">{t.variantLabel}</Kicker>
            <PillGroup pills={pills} value={variantId} onChange={setVariantId} label={t.variantLabel} />
          </div>
        ) : null}

        <div className={styles.buyRow}>
          <QtyStepper value={qty} onChange={setQty} min={1} max={MERCH_MAX_QTY_PER_LINE} locale={locale} />
          <button type="button" className={ctaClass} data-tone="spot" onClick={handleAdd}>
            {t.addToCart}
            <Arrow />
          </button>
        </div>

        <p className={styles.added} role="status">
          {added ? (
            <>
              {t.added}{' '}
              <Link href={`${prefix}/store/cart`} className={money.textLink}>
                {t.addedLink}
              </Link>
            </>
          ) : null}
        </p>
      </Tile>

      <Tile area="text" kind="paper" mark={5} className={styles.words}>
        <Lede className={styles.desc}>{product.description}</Lede>
        <TrustLines locale={locale} />
      </Tile>
    </Sheet>
  );
}
