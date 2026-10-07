'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { MONEY_COPY } from '@sync/civic/press/Money.copy';
import { useAuth } from '@/providers/AuthProvider';
import { PressInput } from '@/components/press';
import { fieldSrcOf } from '@/components/press/bento/field-src';
import { RisoField } from '@/components/press/bento/RisoField';
import { Sheet } from '@/components/press/bento/Sheet';
import { Tile } from '@/components/press/bento/Tile';
import { Arrow } from '@/components/press/bento/parts';
import { Cta, Display, Kicker, Lede, Title, ctaClass } from '@/components/press/bento/type';
import { Skeleton, Tally } from '@/components/press/money/Tally';
import {
  useMerchCartStore,
  cartSubtotal,
  cartShipping,
  cartTotal,
} from '@/stores/merchCartStore';
import {
  MERCH_FREE_SHIPPING_THRESHOLD_ILS,
  MERCH_MAX_QTY_PER_LINE,
} from '@sync/shared';
import type { CheckoutRequest, CheckoutResponse, ShippingAddress } from '@sync/shared';
import { getProductBySlug, localizeProduct } from '@/lib/merch/catalog';
import type { Locale } from '@/lib/i18n';
import { ProductImage } from '../../components/ProductImage';
import { QtyStepper } from '../../components/QtyStepper';
import { useHydrated } from '../../components/useHydrated';
import kit from '@/components/press/bento/Bento.module.css';
import money from '@/components/press/money/Money.module.css';
import styles from './CartView.module.css';
import { localePrefix } from '@/lib/i18n';

interface CartViewCopy {
  genericError: string;
  requiredMsg: string;
  emailMsg: string;
  kicker: string;
  emptyText: string;
  emptyCta: string;
  headline: string;
  headlineRed: string;
  ledgerAria: string;
  perUnit: (n: number) => string;
  removeAria: (name: string) => string;
  summaryKicker: string;
  subtotalLabel: string;
  shippingLabel: string;
  freeLabel: string;
  totalLabel: string;
  freeShippingReached: string;
  freeShippingHint: string;
  checkoutAria: string;
  checkoutHead: string;
  fullNameLabel: string;
  emailLabel: string;
  phoneLabel: string;
  streetLabel: string;
  cityLabel: string;
  zipLabel: string;
  countryNote: string;
  submitting: string;
  checkoutCta: (total: number) => string;
  keepShopping: string;
}

const COPY: Record<Locale, CartViewCopy> = {
  he: {
    genericError: 'משהו השתבש אצלנו, לא אצלכם. נסו שוב בעוד רגע.',
    requiredMsg: 'צריך למלא את השדה הזה כדי להמשיך.',
    emailMsg: 'כתובת האימייל לא נראית תקינה. אפשר לבדוק שוב?',
    kicker: 'העגלה · CART',
    emptyText: 'העגלה ריקה.',
    emptyCta: 'למחלקת החנות',
    headline: 'סקירת',
    headlineRed: 'ההזמנה.',
    ledgerAria: 'פריטים בעגלה',
    perUnit: (n) => `₪${n} ליחידה`,
    removeAria: (name) => `הסרת ${name}`,
    summaryKicker: 'סיכום · SUMMARY',
    subtotalLabel: 'סכום ביניים',
    shippingLabel: 'משלוח',
    freeLabel: 'חינם',
    totalLabel: 'סך הכל לתשלום',
    freeShippingReached: 'משלוח חינם: חציתם את ₪250.',
    freeShippingHint: 'משלוח חינם מעל ₪250.',
    checkoutAria: 'פרטי משלוח',
    checkoutHead: 'פרטי משלוח',
    fullNameLabel: 'שם מלא',
    emailLabel: 'אימייל',
    phoneLabel: 'טלפון',
    streetLabel: 'רחוב ומספר',
    cityLabel: 'עיר',
    zipLabel: 'מיקוד',
    countryNote: 'משלוח לישראל בלבד · תשלום מאובטח בשקלים.',
    submitting: 'רגע…',
    checkoutCta: (total) => `למעבר לתשלום · ₪${total}`,
    keepShopping: 'המשך קנייה ↑',
  },
  en: {
    genericError: 'Something went wrong on our side, not yours. Try again in a moment.',
    requiredMsg: 'This field is needed to continue.',
    emailMsg: 'The email address does not look valid. Care to check it?',
    kicker: 'The Cart · CHECKOUT',
    emptyText: 'The cart is empty.',
    emptyCta: 'To the store desk',
    headline: 'Reviewing the',
    headlineRed: 'order.',
    ledgerAria: 'Items in the cart',
    perUnit: (n) => `₪${n} per unit`,
    removeAria: (name) => `Remove ${name}`,
    summaryKicker: 'The Tally · SUMMARY',
    subtotalLabel: 'Subtotal',
    shippingLabel: 'Shipping',
    freeLabel: 'Free',
    totalLabel: 'Total due',
    freeShippingReached: 'Free shipping: you have passed ₪250.',
    freeShippingHint: 'Free shipping over ₪250.',
    checkoutAria: 'Shipping details',
    checkoutHead: 'Shipping details',
    fullNameLabel: 'Full name',
    emailLabel: 'Email',
    phoneLabel: 'Phone',
    streetLabel: 'Street and number',
    cityLabel: 'City',
    zipLabel: 'Postal code',
    countryNote: 'Shipping within Israel only · Secure payment in shekels.',
    submitting: 'One moment…',
    checkoutCta: (total) => `Proceed to payment · ₪${total}`,
    keepShopping: 'Continue shopping ↑',
  },
};

/** The plate an empty cart prints beside its words. */
const EMPTY_PLATE_SLUG = 'sticker-pack';

type FormState = Omit<ShippingAddress, 'country'>;
type FieldErrors = Partial<Record<keyof FormState, string>>;

const EMPTY_FORM: FormState = {
  fullName: '',
  email: '',
  phone: '',
  street: '',
  city: '',
  zip: '',
};

const isEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);

interface CartViewProps {
  locale: Locale;
}

/**
 * /store/cart as a `column` band (docs/SITE_BENTO.md §5): the headline, the
 * lines, the tally, and the shipping form standing beside them. Empty, it
 * points back to the store beside a printed plate. The cart is persisted in
 * localStorage, so until the client has mounted the band holds skeletons and
 * the server and first client render agree.
 */
export function CartView({ locale }: CartViewProps) {
  const router = useRouter();
  const { isAuthenticated } = useAuth();
  const items = useMerchCartStore((s) => s.items);
  const updateQty = useMerchCartStore((s) => s.updateQty);
  const removeItem = useMerchCartStore((s) => s.removeItem);
  const hydrated = useHydrated();
  const t = COPY[locale];

  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const subtotal = cartSubtotal(items);
  const shipping = cartShipping(items);
  const total = cartTotal(items);
  const freeShippingReached = subtotal >= MERCH_FREE_SHIPPING_THRESHOLD_ILS;

  const setField = (key: keyof FormState, value: string) => {
    setForm((f) => ({ ...f, [key]: value }));
    if (errors[key]) setErrors((e) => ({ ...e, [key]: undefined }));
  };

  const validate = (): boolean => {
    const next: FieldErrors = {};
    (Object.keys(EMPTY_FORM) as (keyof FormState)[]).forEach((k) => {
      if (!form[k].trim()) next[k] = t.requiredMsg;
    });
    if (form.email.trim() && !isEmail(form.email.trim())) {
      next.email = t.emailMsg;
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleCheckout = async () => {
    setSubmitError(null);
    if (items.length === 0) return;

    // Checkout requires sign-in - send guests to sign-in and back to the cart.
    if (!isAuthenticated) {
      router.push(`${localePrefix(locale)}/sign-in?redirect=${localePrefix(locale)}/store/cart`);
      return;
    }

    if (!validate()) return;

    setSubmitting(true);
    try {
      const body: CheckoutRequest = {
        items: items.map((i) => ({
          slug: i.slug,
          variantId: i.variantId,
          quantity: i.quantity,
        })),
        shipping: { ...form, country: 'IL' },
      };

      const res = await fetch('/api/merch/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      if (res.status === 401) {
        router.push(`${localePrefix(locale)}/sign-in?redirect=${localePrefix(locale)}/store/cart`);
        return;
      }
      if (!res.ok) throw new Error('checkout failed');

      const data = (await res.json()) as CheckoutResponse;
      if (!data?.url) throw new Error('no redirect url');

      window.location.href = data.url;
    } catch {
      setSubmitError(t.genericError);
      setSubmitting(false);
    }
  };

  if (!hydrated) {
    return (
      <Sheet composition="column" label={t.kicker}>
        <Tile area="head" kind="bare" mark={1} className={styles.head}>
          <Kicker>{t.kicker}</Kicker>
          <div className={styles.pending} aria-busy="true">
            <Skeleton size="lg" />
            <p className={styles.srOnly} role="status">
              {MONEY_COPY[locale].cart.loadingLabel}
            </p>
          </div>
        </Tile>
        <Tile area="strip" kind="paper" mark={2}>
          <div className={styles.pending} aria-busy="true">
            <Skeleton size="block" />
            <Skeleton />
            <Skeleton size="sm" />
          </div>
        </Tile>
        <Tile area="foot" kind="paper" mark={3}>
          <div className={styles.pending} aria-busy="true">
            <Skeleton />
            <Skeleton size="sm" />
          </div>
        </Tile>
        <Tile area="tall" kind="paper" mark={4}>
          <div className={styles.pending} aria-busy="true">
            <Skeleton size="lg" />
            <Skeleton size="block" />
            <Skeleton size="block" />
          </div>
        </Tile>
      </Sheet>
    );
  }

  if (items.length === 0) {
    const plate = getProductBySlug(EMPTY_PLATE_SLUG);
    const plateName = plate ? localizeProduct(plate, locale).name : '';
    const plateSrc = plate?.images[0];
    return (
      <Sheet composition="column" label={t.kicker}>
        <Tile area="head" kind="bare" mark={1} className={styles.head}>
          <Kicker>{t.kicker}</Kicker>
          <Display>{t.emptyText}</Display>
        </Tile>
        <Tile area="strip" kind="paper" mark={2} className={styles.emptyStrip}>
          <Cta href={`${localePrefix(locale)}/store`} onward>
            {t.emptyCta}
          </Cta>
        </Tile>
        <Tile area="foot" kind="paper" mark={3}>
          <Lede>{t.freeShippingHint}</Lede>
        </Tile>
        <Tile area="tall" kind="media" mark={4} className={styles.plate}>
          {plateSrc ? (
            <RisoField src={fieldSrcOf(plateSrc, plateName)} alt={plateName} className={kit.field} />
          ) : null}
        </Tile>
      </Sheet>
    );
  }

  return (
    <Sheet composition="column" label={t.kicker}>
      <Tile area="head" kind="bare" mark={1} className={styles.head}>
        <Kicker>{t.kicker}</Kicker>
        <Display>
          {t.headline} <span className={money.red}>{t.headlineRed}</span>
        </Display>
      </Tile>

      <Tile area="strip" kind="paper" mark={2} as="section" label={t.ledgerAria} className={styles.strip}>
        <ul className={styles.lines}>
          {items.map((i) => (
            <li key={`${i.productId}:${i.variantId}`} className={styles.line}>
              <div className={styles.thumb}>
                <ProductImage src={i.image} alt="" name={i.name} size="card" />
              </div>

              <div className={styles.lineMain}>
                <Link href={`${localePrefix(locale)}/store/${i.slug}`} className={styles.lineName}>
                  {i.name}
                </Link>
                <span className={styles.lineMeta}>
                  {i.variantLabel} · {t.perUnit(i.unitPriceILS)}
                </span>
              </div>

              <div className={styles.lineControls}>
                <QtyStepper
                  value={i.quantity}
                  onChange={(q) => updateQty(i.productId, i.variantId, q)}
                  min={1}
                  max={MERCH_MAX_QTY_PER_LINE}
                  locale={locale}
                />
                <span className={styles.lineTotal}>₪{i.unitPriceILS * i.quantity}</span>
                <button
                  type="button"
                  className={styles.remove}
                  onClick={() => removeItem(i.productId, i.variantId)}
                  aria-label={t.removeAria(i.name)}
                >
                  <span aria-hidden>✕</span>
                </button>
              </div>
            </li>
          ))}
        </ul>
      </Tile>

      <Tile area="foot" kind="paper" mark={3} className={styles.foot}>
        <Kicker>{t.summaryKicker}</Kicker>
        <Tally
          rows={[
            { label: t.subtotalLabel, value: `₪${subtotal}` },
            { label: t.shippingLabel, value: shipping === 0 ? t.freeLabel : `₪${shipping}` },
            { label: t.totalLabel, value: `₪${total}`, strong: true },
          ]}
        />
        <Lede>{freeShippingReached ? t.freeShippingReached : t.freeShippingHint}</Lede>
      </Tile>

      <Tile area="tall" kind="paper" mark={4} as="section" label={t.checkoutAria} className={styles.checkout}>
        <Title>{t.checkoutHead}</Title>

        <div className={styles.form}>
          <div className={styles.formGrid}>
            <PressInput
              label={t.fullNameLabel}
              value={form.fullName}
              onChange={(e) => setField('fullName', e.currentTarget.value)}
              error={errors.fullName}
              autoComplete="name"
              className={styles.span2}
            />
            <PressInput
              label={t.emailLabel}
              type="email"
              inputMode="email"
              value={form.email}
              onChange={(e) => setField('email', e.currentTarget.value)}
              error={errors.email}
              autoComplete="email"
              dir="ltr"
            />
            <PressInput
              label={t.phoneLabel}
              type="tel"
              inputMode="tel"
              value={form.phone}
              onChange={(e) => setField('phone', e.currentTarget.value)}
              error={errors.phone}
              autoComplete="tel"
              dir="ltr"
            />
            <PressInput
              label={t.streetLabel}
              value={form.street}
              onChange={(e) => setField('street', e.currentTarget.value)}
              error={errors.street}
              autoComplete="address-line1"
              className={styles.span2}
            />
            <PressInput
              label={t.cityLabel}
              value={form.city}
              onChange={(e) => setField('city', e.currentTarget.value)}
              error={errors.city}
              autoComplete="address-level2"
            />
            <PressInput
              label={t.zipLabel}
              inputMode="numeric"
              value={form.zip}
              onChange={(e) => setField('zip', e.currentTarget.value)}
              error={errors.zip}
              autoComplete="postal-code"
              dir="ltr"
            />
          </div>
        </div>

        <p className={styles.countryNote}>{t.countryNote}</p>

        {submitError ? (
          <p className={styles.submitError} role="alert">
            <span aria-hidden>✕ </span>
            {submitError}
          </p>
        ) : null}

        <div className={styles.actionBar}>
          <button
            type="button"
            className={ctaClass}
            data-tone="spot"
            onClick={handleCheckout}
            disabled={submitting}
          >
            {submitting ? t.submitting : t.checkoutCta(total)}
            <Arrow />
          </button>
          <Link href={`${localePrefix(locale)}/store`} className={`${money.textLink} ${styles.keepShopping}`}>
            {t.keepShopping}
          </Link>
        </div>
      </Tile>
    </Sheet>
  );
}
