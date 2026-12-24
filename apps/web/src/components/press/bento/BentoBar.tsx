'use client';

import Link from 'next/link';
import { BENTO_COPY } from '@sync/civic/press/Bento.copy';
import { CHROME_COPY } from '@sync/civic/press/Chrome.copy';
import { MASTHEAD_COPY } from '@sync/civic/press/Masthead.copy';
import { AuthIsland } from '@/components/press/chrome/AuthIsland';
import { PhoneGlyph } from '@/components/press/chrome/glyphs';
import { LanguageLink } from '@/components/press/chrome/LanguageLink';
import { localePath, navHref, type Locale } from '@/lib/i18n';
import { LiveToggle } from './BentoStage';
import { LogoMark } from './LogoMark';
import styles from './Chrome.module.css';

/**
 * The site's bar (docs/HOME_CANVAS_BUILD.md §4.0; owner direction 2026-12-24): one quiet line
 * on every page. At its start the app icon home and the app call, the bar's one filled control;
 * at its end the reader's own (`AuthIsland`: a guest's sign-in, a member's bell and account)
 * and the other edition of this same page under the language glyph, the far end's; before them
 * the pause on everything live (WCAG 2.2.2), which the home's hero prints on its own ticker
 * instead (Bento.module.css). The site's
 * pages are the colophon's links. The bar is a container: where it is too narrow
 * (Chrome.module.css) the language goes to the colophon and the member's account folds to its
 * photo.
 */
export function BentoBar({ locale }: { readonly locale: Locale }) {
  const m = MASTHEAD_COPY[locale];
  const c = CHROME_COPY[locale];

  return (
    <header className={styles.bar}>
      <LogoMark href={localePath(locale)} label={m.homeAriaLabel} priority />
      <Link
        href={navHref(locale, c.appHref)}
        className={`${styles.control} ${styles.controlPrimary}`}
      >
        <PhoneGlyph className={styles.controlGlyph} />
        {c.appCall}
      </Link>
      <div className={styles.barEnd}>
        <LiveToggle
          label={BENTO_COPY[locale].liveToggle}
          className={`${styles.control} ${styles.controlIcon}`}
        />
        <AuthIsland locale={locale} />
        <LanguageLink
          locale={locale}
          className={`${styles.control} ${styles.controlIcon} ${styles.barWide}`}
        />
      </div>
    </header>
  );
}
