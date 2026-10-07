import Link from 'next/link';
import type { Locale } from '@/lib/i18n';
import { localePrefix } from '@/lib/i18n';
import styles from './CivicMandate.module.css';
import { DECLARATION_COPY as COPY } from '@sync/civic/press/WhatIsTaruu.copy';

interface CivicMandateProps {
  locale?: Locale;
}

/**
 * The mandate itself, lifted out of the explainer that precedes it. The claim
 * that a civic sovereign's will is binding is the load-bearing sentence of the
 * whole argument, so it gets its own editorial beat rather than a paragraph
 * column beside the mechanism list.
 */
export function CivicMandate({ locale = 'he' }: CivicMandateProps) {
  const t = COPY[locale];
  return (
    <section
      id="civic-mandate"
      className={styles.section}
      aria-labelledby="civic-mandate-statement"
    >
      <div className={styles.inner}>
        <div className={styles.editionLine}>
          <span>{t.editionLine}</span>
          <span aria-hidden>{t.editionEcho}</span>
        </div>

        <p className={styles.label}>{t.label}</p>

        <blockquote id="civic-mandate-statement" className={styles.statement}>
          {t.lead}<strong>{t.strong1}</strong>{t.mid}{' '}
          <strong>{t.strong2}</strong>{t.tail}{' '}
          <strong className={styles.binding}>{t.strong3}</strong>
        </blockquote>

        <div className={styles.foot}>
          <p className={styles.footnote}>{t.footnote}</p>
          <Link href={`${localePrefix(locale)}/sign-up`} className={styles.cta}>
            {t.cta} <span aria-hidden>{t.arrow}</span>
          </Link>
        </div>
      </div>
    </section>
  );
}
