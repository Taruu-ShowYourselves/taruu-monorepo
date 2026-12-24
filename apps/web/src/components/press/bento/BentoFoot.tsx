import Link from 'next/link';
import { CONTACT_EMAIL, WHATSAPP_FOUNDERS_LINK } from '@sync/shared';
import { CHROME_COPY } from '@sync/civic/press/Chrome.copy';
import { COLOPHON_COPY } from '@/components/press/sections/Colophon.copy';
import { AppCall } from '@/components/press/chrome/AppCall';
import { LanguageLink } from '@/components/press/chrome/LanguageLink';
import { localePath, navHref, type Locale } from '@/lib/i18n';
import { LogoMark } from './LogoMark';
import styles from './Chrome.module.css';

/**
 * The colophon (docs/HOME_CANVAS_BUILD.md §4.7), on every page: one band on
 * the ink to the screen's edges, its words a night region. Centred over it
 * the closing line; under it the app call (`AppCall`) with the tagline,
 * beside the site's links in three short columns (the site's pages: the bar
 * carries none); under a hairline the red mark and the legal line, the
 * founders' group and the way to write to us, and on a phone the other
 * edition the bar has no room for. The accent prints on the app call alone.
 */
export function BentoFoot({ locale }: { readonly locale: Locale }) {
  const t = COLOPHON_COPY[locale];
  const c = CHROME_COPY[locale];
  const groups: readonly { head: string; pairs: readonly (readonly [string, string])[] }[] = [
    {
      head: t.productHead,
      pairs: [
        ['about', t.about],
        ['votes', t.votes],
        ['economics', t.economics],
        ['treasury', t.treasury],
      ],
    },
    {
      head: t.supportHead,
      pairs: [
        ['faq', t.faq],
        ['pricing', t.pricing],
        ['support', t.contact],
      ],
    },
    {
      head: t.legalHead,
      pairs: [
        ['privacy', t.privacy],
        ['terms', t.terms],
        ['refund', t.refund],
      ],
    },
  ];

  return (
    <footer className={styles.foot}>
      <div className={styles.footInner} data-theme="dark">
        <p className={styles.footHead}>{c.footHeadline}</p>
        <div className={styles.footBody}>
          <div className={styles.footAsk}>
            <AppCall locale={locale} />
            <p className={styles.footTagline}>{t.tagline}</p>
          </div>
          <nav className={styles.footLinks} aria-label={t.navLabel}>
            {groups.map((group) => (
              <div key={group.head} className={styles.footGroup}>
                <span className={styles.footGroupHead}>{group.head}</span>
                <ul>
                  {group.pairs.map(([href, label]) => (
                    <li key={href}>
                      <Link href={navHref(locale, href)}>{label}</Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        </div>
        <div className={styles.footBase}>
          <div className={styles.footMark}>
            <LogoMark href={localePath(locale)} label={t.wordmark} />
            <span>{t.copyright}</span>
          </div>
          <div className={styles.footContacts}>
            <LanguageLink
              locale={locale}
              named
              className={`${styles.footContact} ${styles.footLanguage}`}
            />
            <a
              href={WHATSAPP_FOUNDERS_LINK}
              target="_blank"
              rel="noopener noreferrer"
              className={`${styles.footContact} ${styles.footContactFilled}`}
            >
              {t.foundersCta}
            </a>
            <a href={`mailto:${CONTACT_EMAIL}`} className={styles.footContact}>
              {t.contactLabel}
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}
