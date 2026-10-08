'use client';

import Link from 'next/link';
import { BENTO_COPY } from '@sync/civic/press/Bento.copy';
import type { MembershipCopy } from '@sync/civic/press/ActAuth.copy';
import { BentoMain } from '@/components/press/bento/BentoChrome';
import { PlateTile } from '@/components/press/bento/PlateTile';
import { Sheet } from '@/components/press/bento/Sheet';
import { Notch, Tile } from '@/components/press/bento/Tile';
import { Cta, Display, Kicker, Lede, Tag } from '@/components/press/bento/type';
import { GoogleMark } from '@/components/uikit/google-mark';
import { localePrefix, navHref, type Locale } from '@/lib/i18n';
import act from '@/components/press/act/Act.module.css';
import styles from './page.module.css';

interface MembershipDeskProps {
  readonly page: 'sign-in' | 'sign-up';
  readonly locale: Locale;
  readonly t: MembershipCopy;
  readonly error: string | null;
  /** The auth provider is still settling, or the OAuth redirect is in flight. */
  readonly pending: boolean;
  readonly connecting: boolean;
  readonly onGoogle: () => void;
  /** The other door: sign-up from sign-in, sign-in from sign-up. */
  readonly switchHref: string;
}

/**
 * The membership desk in `notch` (docs/SITE_BENTO.md §5): the Google door in
 * the slab at its own height, the reason to come in on ink, the square's
 * plate, and the other door with what membership carries. Presentation only:
 * each page keeps its own hooks, effects and redirect.
 */
export function MembershipDesk({
  page,
  locale,
  t,
  error,
  pending,
  connecting,
  onGoogle,
  switchHref,
}: MembershipDeskProps) {
  const plate = BENTO_COPY[locale].slab;

  return (
    <BentoMain page={page}>
      <Sheet composition="notch" label={t.kicker}>
        <Tile area="slab" kind="paper" mark={1} className={styles.desk}>
          <Tag dot>{t.kicker}</Tag>
          <Display className={styles.title}>
            {t.titleLead} <span className={act.red}>{t.titleRed}</span>
          </Display>
          <Lede className={styles.standfirst}>{t.standfirst}</Lede>

          {error && (
            <p className={`${act.alert} ${styles.error}`} role="alert">
              <span aria-hidden>✕</span>
              {error}
            </p>
          )}

          <button type="button" className={styles.googleBtn} onClick={onGoogle} disabled={pending}>
            <span
              className={connecting ? `${styles.googleGlyph} ${styles.googleGlyphPending}` : styles.googleGlyph}
              aria-hidden
            >
              <GoogleMark />
            </span>
            <span>{pending ? t.googleCtaLoading : t.googleCta}</span>
          </button>

          <p className={styles.freeNote}>{t.freeNote}</p>
          <p className={act.note}>
            {t.termsPrefix}{' '}
            <Link href={`${localePrefix(locale)}/terms`} className={styles.link}>
              {t.termsLink}
            </Link>{' '}
            {t.termsJoin}
            <Link href={`${localePrefix(locale)}/privacy`} className={styles.link}>
              {t.privacyLink}
            </Link>
          </p>
        </Tile>

        <Tile area="a" kind="ink" mark={2} className={styles.brand}>
          <p className={styles.brandLine}>
            {t.brand.line} <span className={act.red}>{t.brand.lineRed}</span>
          </p>
          <Lede>{t.brand.sub}</Lede>
          <nav aria-label={t.brand.followsLabel}>
            <ul className={styles.follows}>
              {t.brand.follows.map((follow) => (
                <li key={follow.href}>
                  <Link href={navHref(locale, follow.href)} className={styles.follow}>
                    {follow.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </Tile>

        <PlateTile area="b" plate={plate} mark={3} className={act.plate}>
          <Notch corner="bottom-start" mark={4}>
            <Tag dot>{t.features.scope}</Tag>
          </Notch>
        </PlateTile>

        <Tile area="c" kind="paper" mark={5} className={styles.door}>
          <Kicker>{t.dividerPrompt}</Kicker>
          <Cta href={switchHref} tone="secondary" onward>
            {t.switchCta}
          </Cta>
          <ul className={act.rows}>
            <li>
              <i className={act.dot} aria-hidden />
              {t.features.oneVoice}
            </li>
            <li>
              <i className={act.dot} aria-hidden />
              {t.features.openResults}
            </li>
          </ul>
          <p className={act.note}>{t.trust}</p>
        </Tile>
      </Sheet>
    </BentoMain>
  );
}
