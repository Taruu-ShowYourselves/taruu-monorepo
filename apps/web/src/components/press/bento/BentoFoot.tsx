import Link from 'next/link';
import { CONTACT_EMAIL, WHATSAPP_FOUNDERS_LINK } from '@sync/shared';
import { BENTO_COPY } from '@sync/civic/press/Bento.copy';
import { INTRO_COPY } from '@sync/civic/press/Intro.copy';
import { INTRO_SOCIALS } from '@sync/civic/press/socials';
import { COLOPHON_COPY } from '@/components/press/sections/Colophon.copy';
import { SubscribeForm } from '@/components/press/sections/SubscribeForm';
import { CountdownClock } from '@/components/press/Countdown/Countdown';
import { SocialMark } from '@/components/uikit/social-mark';
import { hasLaunched } from '@/lib/launch';
import { localePath, navHref, type Locale } from '@/lib/i18n';
import { fieldSrcOf } from './field-src';
import { RisoField } from './RisoField';
import { Sheet } from './Sheet';
import { Tile } from './Tile';
import { LedgerOpenFlag } from './LedgerTicker';
import { Arrow } from './parts';
import styles from './Bento.module.css';

/**
 * The colophon as a band (docs/SITE_BENTO.md §3): the subscribe ask with its
 * clock, the imprint with the paper's social accounts, the site's links in
 * two groups and the legal line, set
 * in a `ribbon` so it reads as a page of its own rather than a template's
 * four columns. Every word is the Colophon's.
 */
export function BentoFoot({ locale }: { readonly locale: Locale }) {
  const t = COLOPHON_COPY[locale];
  const plate = BENTO_COPY[locale].rail;
  const launched = hasLaunched(Date.now());
  const links = (pairs: readonly (readonly [string, string])[]) =>
    pairs.map(([href, label]) => (
      <li key={href}>
        <Link href={navHref(locale, href)}>{label}</Link>
      </li>
    ));

  return (
    <footer id="subscribe" className={styles.foot}>
      <Sheet composition="ribbon" label={t.navLabel}>
        <Tile area="head" kind="bare" mark={1} className={styles.footAsk}>
          <span className={styles.kicker}>{t.kicker}</span>
          <h2 className={styles.footHead}>
            {t.subHead} <span className={styles.footRed}>{launched ? t.subHeadRedLive : t.subHeadRed}</span>
          </h2>
          <div className={styles.footForm}>
            {launched ? (
              <LedgerOpenFlag locale={locale} className={styles.footLive} />
            ) : (
              <CountdownClock locale={locale} />
            )}
            <SubscribeForm locale={locale} />
          </div>
        </Tile>
        <Tile area="media" kind="media" mark={2}>
          <RisoField src={fieldSrcOf(plate.src, plate.alt)} alt={plate.alt} />
        </Tile>
        <Tile area="ctrl" kind="ink" mark={3} className={styles.footImprint}>
          <Link href={localePath(locale)} className={styles.footWordmark}>
            {t.wordmark}
          </Link>
          <p className={styles.footTagline}>{t.tagline}</p>
          <a href={WHATSAPP_FOUNDERS_LINK} target="_blank" rel="noopener noreferrer" className={styles.footFounders}>
            {t.foundersCta}
            <Arrow />
          </a>
          <nav className={styles.footSocials} aria-label={INTRO_COPY[locale].socialsAria}>
            {INTRO_SOCIALS.map((social) => (
              <a
                key={social.href}
                href={social.href}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={social.label}
                className={styles.footSocial}
              >
                <SocialMark glyph={social.icon} fillClassName={styles.footSocialFill} />
              </a>
            ))}
          </nav>
          <p className={styles.footContact}>
            {t.contactLabel} <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
          </p>
        </Tile>
        <Tile area="note" kind="paper" mark={4} as="nav" label={t.navLabel} className={styles.footLinks}>
          <div>
            <span className={styles.kicker}>{t.productHead}</span>
            <ul>
              {links([
                ['about', t.about],
                ['votes', t.votes],
                ['economics', t.economics],
                ['treasury', t.treasury],
              ])}
            </ul>
          </div>
          <div>
            <span className={styles.kicker}>{t.supportHead}</span>
            <ul>
              {links([
                ['faq', t.faq],
                ['pricing', t.pricing],
                ['support', t.contact],
              ])}
            </ul>
          </div>
        </Tile>
        <Tile area="wide" kind="paper" mark={5} className={styles.footLegal}>
          <span className={styles.kicker}>{t.legalHead}</span>
          <ul>
            {links([
              ['privacy', t.privacy],
              ['terms', t.terms],
              ['refund', t.refund],
            ])}
          </ul>
          <p className={styles.footLine}>
            <span>{t.copyright}</span>
            <span>{t.credit}</span>
          </p>
        </Tile>
      </Sheet>
    </footer>
  );
}
