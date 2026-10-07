import type { Metadata } from 'next';
import Link from 'next/link';
import { MERCH_FREE_SHIPPING_THRESHOLD_ILS } from '@sync/shared';
import { MONEY_COPY } from '@sync/civic/press/Money.copy';
import { BentoMain } from '@/components/press/bento/BentoChrome';
import { fieldSrcOf } from '@/components/press/bento/field-src';
import { RisoField } from '@/components/press/bento/RisoField';
import { Sheet } from '@/components/press/bento/Sheet';
import { Notch, Tile } from '@/components/press/bento/Tile';
import { DotDisc } from '@/components/press/bento/parts';
import { BigFigure, Kicker, Lede, Tag, Title, TitleSm } from '@/components/press/bento/type';
import { MERCH_CATALOG, localizeProduct } from '@/lib/merch/catalog';
import { localePrefix, type Locale } from '@/lib/i18n';
import { CartTile } from './components/CartTile';
import { ProductImage } from './components/ProductImage';
import { TrustLines } from './components/TrustLines';
import kit from '@/components/press/bento/Bento.module.css';
import money from '@/components/press/money/Money.module.css';
import styles from './page.module.css';

const METADATA: Record<Locale, Metadata> = {
  he: {
    title: 'חנות המערכת',
    description:
      'מרצ׳נדייז המערכת: חולצות, מדבקות, כרזות וספלים בהדפס דו-צבעי. משלוח חינם מעל ₪250.',
  },
  en: {
    title: 'The Store',
    description:
      'Editorial merchandise: tees, stickers, posters and mugs in a two-colour print. Free shipping over ₪250.',
  },
};

interface StorePageCopy {
  kicker: string;
  headline: string;
  headlineRed: string;
  standfirst: string;
  categoryLabel: Record<string, string>;
  fromPrice: (n: number) => string;
  cardMore: string;
}

const COPY: Record<Locale, StorePageCopy> = {
  he: {
    kicker: 'חנות המערכת · THE STORE',
    headline: 'לובשים את הקהילה.',
    headlineRed: 'במספרים.',
    standfirst:
      'מחלקת המודעות של תַּרְאוּ: הדפס מערכת על כותנה כבדה, ויניל ונייר ארכיון. דו-צבעי, חד פינות, בלי גרדיאנטים. כל פריט הוא הצהרת אזרחות שאפשר ללבוש, להדביק או למסגר. משלוח חינם מעל ₪250.',
    categoryLabel: {
      apparel: 'הלבשה',
      sticker: 'מדבקות',
      accessory: 'אביזרים',
      print: 'הדפסים',
    },
    fromPrice: (n) => `מ-₪${n}`,
    cardMore: 'לפרטים ←',
  },
  en: {
    kicker: 'The Merchandise Desk · THE STORE',
    headline: 'Wear the community.',
    headlineRed: 'In numbers.',
    standfirst:
      'Taruu’s advertising department: editorial print on heavy cotton, vinyl and archival paper. Two-colour, hard-edged, no gradients. Every item is a statement of citizenship you can wear, stick or frame. Free shipping over ₪250.',
    categoryLabel: {
      apparel: 'Apparel',
      sticker: 'Stickers',
      accessory: 'Accessories',
      print: 'Prints',
    },
    fromPrice: (n) => `From ₪${n}`,
    cardMore: 'Details →',
  },
};

/** The plates the store prints as riso fields: the poster opens it, the tote stands beside the catalogue. */
const OPENING_SLUG = 'manifesto-poster';
const CATALOGUE_SLUG = 'tote-bag';
/** The mosaic's product slots, in reading order. */
const PRODUCT_AREAS = ['a', 'b', 'c', 'd', 'e'] as const;

interface StorePageProps {
  params: Promise<{ locale: Locale }>;
}

export async function generateMetadata({ params }: StorePageProps): Promise<Metadata> {
  const { locale } = await params;
  return METADATA[locale];
}

/**
 * /store (docs/SITE_BENTO.md §5, Money). The opening is a `split`: the
 * poster printed as a riso field, the headline beneath it, the live cart as
 * the screen's one spot and the store's two promises. The catalogue follows
 * in a `mosaic`: one card per active product, the free-shipping threshold,
 * and the tote printed beside them. Every price is the catalogue's.
 */
export default async function StorePage({ params }: StorePageProps) {
  const { locale } = await params;
  const t = COPY[locale];
  const m = MONEY_COPY[locale].store;
  const prefix = localePrefix(locale);
  const products = MERCH_CATALOG.filter((p) => p.active).map((p) => localizeProduct(p, locale));

  const plateOf = (slug: string) => {
    const product = products.find((p) => p.slug === slug) ?? products[0];
    return product ? { src: product.images[0] ?? '', alt: product.name } : null;
  };
  const opening = plateOf(OPENING_SLUG);
  const beside = plateOf(CATALOGUE_SLUG);
  const categoryOf = (category: string) => t.categoryLabel[category] ?? category;
  const categories = [...new Set(products.map((p) => categoryOf(p.category)))].join(' · ');

  return (
    <BentoMain page="store">
      <Sheet composition="split" height="opening" label={t.kicker}>
        <Tile area="slab" kind="media" mark={1}>
          {opening?.src ? (
            <RisoField src={fieldSrcOf(opening.src, opening.alt)} alt={opening.alt} className={kit.field} />
          ) : null}
          <Notch corner="bottom-start" mark={2}>
            <Tag dot>{t.kicker}</Tag>
          </Notch>
        </Tile>

        <Tile area="text" kind="paper" mark={3} className={styles.lead}>
          <Title as="h1">
            {t.headline} <span className={money.red}>{t.headlineRed}</span>
          </Title>
          <Lede>{t.standfirst}</Lede>
        </Tile>

        <CartTile area="a" mark={4} href={`${prefix}/store/cart`} locale={locale} />

        <Tile area="b" kind="paper" mark={5} className={styles.promise}>
          <DotDisc rings={6} className={styles.disc} />
          <TrustLines locale={locale} />
        </Tile>
      </Sheet>

      {products.length > 0 ? (
        <Sheet composition="mosaic" label={m.catalogueTitle} id="catalogue">
          <Tile area="head" kind="bare" mark={1} className={styles.head}>
            <Kicker>{categories}</Kicker>
            <Title>{m.catalogueTitle}</Title>
          </Tile>

          {PRODUCT_AREAS.map((area, index) => {
            const product = products[index];
            if (!product) return null;
            return (
              <Tile key={product.id} area={area} kind="paper" mark={index + 2} as="article" className={styles.card}>
                <div className={styles.cardInner}>
                  <div className={styles.cardFig}>
                    <ProductImage src={product.images[0] ?? ''} alt={product.name} name={product.name} size="card" />
                  </div>
                  <div className={styles.cardText}>
                    <span className={styles.cardCat}>{categoryOf(product.category)}</span>
                    <TitleSm>
                      <Link href={`${prefix}/store/${product.slug}`} className={styles.cardLink}>
                        {product.name}
                      </Link>
                    </TitleSm>
                    <p className={styles.cardFoot}>
                      <span className={styles.cardPrice}>{t.fromPrice(product.basePriceILS)}</span>
                      <span aria-hidden>{t.cardMore}</span>
                    </p>
                  </div>
                </div>
              </Tile>
            );
          })}

          <Tile area="f" kind="paper" mark={7} className={styles.shipping}>
            <Kicker>{m.shippingKicker}</Kicker>
            <BigFigure className={styles.threshold}>₪{MERCH_FREE_SHIPPING_THRESHOLD_ILS}</BigFigure>
            <Lede>{m.shippingLead}</Lede>
          </Tile>

          <Tile area="tall" kind="media" mark={8}>
            {beside?.src ? (
              <RisoField src={fieldSrcOf(beside.src, beside.alt)} alt={beside.alt} className={kit.field} />
            ) : null}
            <Notch corner="bottom-start" mark={9}>
              <Tag dot>{m.printTag}</Tag>
            </Notch>
          </Tile>
        </Sheet>
      ) : null}
    </BentoMain>
  );
}
