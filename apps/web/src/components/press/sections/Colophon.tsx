import Link from 'next/link';
import { NewsButton } from '@/components/press/NewsButton';
import { CountdownClock } from '@/components/press/Countdown/Countdown';
import { SubscribeForm } from './SubscribeForm';
import type { Locale } from '@/lib/i18n';
import styles from './Colophon.module.css';
import { CONTACT_EMAIL, WHATSAPP_FOUNDERS_LINK } from '@sync/shared';
import { localePath, localePrefix } from '@/lib/i18n';
import { COLOPHON_COPY } from './Colophon.copy';

const WHATSAPP_LINK = WHATSAPP_FOUNDERS_LINK;

/* Mirrors LAUNCH_AT in Countdown.tsx - the fixed national launch moment
   (04.08.26, midnight Israel time). A fixed date means server and client
   reach the same verdict, so SSR never flashes the wrong composition. */
const LAUNCH_AT = Date.parse('2026-08-04T00:00:00+03:00');

interface ColophonProps {
  locale?: Locale;
}

export function Colophon({ locale = 'he' }: ColophonProps) {
  const t = COLOPHON_COPY[locale];
  const launched = Date.now() >= LAUNCH_AT;
  return (
    <footer id="subscribe" className={styles.colophon}>
      {/* Subscribe */}
      <div className={styles.subscribe}>
        <div className={styles.subLeft}>
          <span className={styles.kicker}>
            <span aria-hidden className={styles.tick} />
            {t.kicker}
          </span>
          <h2 className={styles.subHead}>
            {t.subHead}{' '}
            <span className={styles.red}>{launched ? t.subHeadRedLive : t.subHeadRed}</span>
          </h2>
        </div>
        <div className={styles.subRight}>
          {launched ? (
            <span className={styles.liveFlag}>{t.liveFlag}</span>
          ) : (
            <CountdownClock className={styles.countdown} locale={locale} />
          )}
          <SubscribeForm locale={locale} />
        </div>
      </div>

      <div className={styles.ruleMast} />

      {/* Colophon / imprint */}
      <div className={styles.imprint}>
        <div className={styles.brand}>
          <Link href={localePath(locale)} className={styles.wordmark}>
            {t.wordmark}
          </Link>
          <p className={styles.tagline}>{t.tagline}</p>
          <NewsButton
            href={WHATSAPP_LINK}
            target="_blank"
            rel="noopener noreferrer"
            variant="red"
            size="sm"
            className={`${styles.foundersCta} ${styles.btnOnInk}`}
            trailing={<span aria-hidden>{t.arrow}</span>}
          >
            {t.foundersCta}
          </NewsButton>

          <div className={styles.contact}>
            <span className={styles.contactLabel}>{t.contactLabel}</span>
            <a href={`mailto:${CONTACT_EMAIL}`} className={styles.contactMail}>
              {CONTACT_EMAIL}
            </a>
          </div>
        </div>

        <nav className={styles.cols} aria-label={t.navLabel}>
          <div className={styles.col}>
            <span className={styles.colHead}>{t.productHead}</span>
            <Link href={`${localePrefix(locale)}/about`}>{t.about}</Link>
            <Link href={`${localePrefix(locale)}/votes`}>{t.votes}</Link>
            <Link href={`${localePrefix(locale)}/economics`}>{t.economics}</Link>
            <Link href={`${localePrefix(locale)}/treasury`}>{t.treasury}</Link>
          </div>
          <div className={styles.col}>
            <span className={styles.colHead}>{t.supportHead}</span>
            <Link href={`${localePrefix(locale)}/faq`}>{t.faq}</Link>
            <Link href={`${localePrefix(locale)}/pricing`}>{t.pricing}</Link>
            <Link href={`${localePrefix(locale)}/support`}>{t.contact}</Link>
          </div>
          <div className={styles.col}>
            <span className={styles.colHead}>{t.legalHead}</span>
            <Link href={`${localePrefix(locale)}/privacy`}>{t.privacy}</Link>
            <Link href={`${localePrefix(locale)}/terms`}>{t.terms}</Link>
            <Link href={`${localePrefix(locale)}/refund`}>{t.refund}</Link>
          </div>
        </nav>
      </div>

      <div className={styles.ruleHair} />
      <div className={styles.bottom}>
        <span>{t.copyright}</span>
        <span>{t.credit}</span>
      </div>
    </footer>
  );
}
