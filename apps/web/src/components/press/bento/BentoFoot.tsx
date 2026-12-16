import Link from 'next/link';
import { CONTACT_EMAIL, WHATSAPP_FOUNDERS_LINK } from '@sync/shared';
import { INTRO_COPY } from '@sync/civic/press/Intro.copy';
import { INTRO_SOCIALS } from '@sync/civic/press/socials';
import { COLOPHON_COPY } from '@/components/press/sections/Colophon.copy';
import { SubscribeForm } from '@/components/press/sections/SubscribeForm';
import { SocialMark } from '@/components/uikit/social-mark';
import { hasLaunched } from '@/lib/launch';
import { localePath, navHref, type Locale } from '@/lib/i18n';
import { LogoMark } from './LogoMark';
import styles from './Chrome.module.css';

/**
 * The colophon (docs/HOME_VOTE_DESK.md §2), on every page: the Colophon's
 * words in one compact band - the mark and the
 * tagline, the site's links in three short columns, the subscribe ask on
 * one line - and under a hairline the legal line, the contact, the founders'
 * group and the paper's accounts, every control the quiet bar's own.
 */
export function BentoFoot({ locale }: { readonly locale: Locale }) {
  const t = COLOPHON_COPY[locale];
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
    <footer id="subscribe" className={styles.quietFoot}>
      <div className={styles.quietFootTop}>
        <div className={styles.quietFootBrand}>
          <LogoMark href={localePath(locale)} label={t.wordmark} />
          <p className={styles.quietFootTagline}>{t.tagline}</p>
        </div>
        <nav className={styles.quietFootLinks} aria-label={t.navLabel}>
          {groups.map((group) => (
            <div key={group.head} className={styles.quietFootGroup}>
              <span className={styles.quietFootGroupHead}>{group.head}</span>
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
        <div className={styles.quietFootAsk}>
          <p className={styles.quietFootHead}>
            {t.subHead} {hasLaunched(Date.now()) ? t.subHeadRedLive : t.subHeadRed}
          </p>
          <SubscribeForm
            locale={locale}
            variant="compact"
            submitClassName={`${styles.control} ${styles.controlPrimary}`}
          />
        </div>
      </div>
      <div className={styles.quietFootLine}>
        <span>{t.copyright}</span>
        <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
        <a
          href={WHATSAPP_FOUNDERS_LINK}
          target="_blank"
          rel="noopener noreferrer"
          className={styles.control}
        >
          {t.foundersCta}
        </a>
        <nav className={styles.quietFootSocials} aria-label={INTRO_COPY[locale].socialsAria}>
          {INTRO_SOCIALS.map((social) => (
            <a
              key={social.href}
              href={social.href}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={social.label}
              className={`${styles.control} ${styles.controlIcon}`}
            >
              <SocialMark glyph={social.icon} fillClassName={styles.footSocialFill} />
            </a>
          ))}
        </nav>
        <span>{t.credit}</span>
      </div>
    </footer>
  );
}
