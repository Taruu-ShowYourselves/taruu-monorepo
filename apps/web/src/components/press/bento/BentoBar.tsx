'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { BENTO_COPY } from '@sync/civic/press/Bento.copy';
import { MASTHEAD_COPY } from '@sync/civic/press/Masthead.copy';
import { isQuietChromePath } from '@sync/civic/press/home-running-order';
import {
  AccountCluster,
  MoreMenu,
  type AccountClasses,
  type MoreMenuClasses,
} from '@/components/press/Masthead/navParts';
import { localePath, localePrefix, localeSwitchPath, navHref, type Locale } from '@/lib/i18n';
import { useAuth } from '@/providers/AuthProvider';
import { LivePulse, LIVE_PULSE_HASH } from '@/components/press/home/LivePulse';
import { LiveToggle, PrintToggle } from './BentoStage';
import { TownFinder } from './TownFinder';
import { Arrow } from './parts';
import styles from './Bento.module.css';

const MORE_CLASSES: MoreMenuClasses = {
  trigger: styles.menuPill,
  caret: styles.menuCaret,
  content: styles.menuSheet,
  separator: styles.menuRule,
  label: styles.menuLabel,
  item: styles.menuItem,
};

/** The quiet bar's menu: its trigger is the bar's one control, its sheet the menu's own. */
const QUIET_MORE_CLASSES: MoreMenuClasses = {
  ...MORE_CLASSES,
  trigger: styles.control,
  caret: styles.controlCaret,
};

const ACCOUNT_CLASSES: AccountClasses = {
  root: styles.account,
  cityChip: styles.cityChip,
  cityGlyph: styles.cityGlyph,
  avatarBtn: styles.avatar,
  avatarImg: styles.avatarImg,
  avatarInitials: styles.avatarInitials,
  menu: styles.menuSheet,
  menuHeader: styles.menuLabel,
  menuRow: styles.menuItem,
  menuRule: styles.menuRule,
};

/**
 * The site's bar (docs/SITE_BENTO.md §3): the wordmark home, the masthead's
 * navigation (the primary entries as pills, the rest under one menu), the
 * town finder, the print toggle, the other edition of this same page, and
 * the reader's account or the way in. Every entry is the masthead's own; nothing here is
 * a destination the site does not have. The masthead's live pulse opens the
 * events dashboard over whatever page is printed (`LivePulse`).
 */
/** The app icon (public/logo.png): its file and its intrinsic size, in pixels. */
const LOGO = { src: '/logo.png', size: 300 } as const;

export function BentoBar({ locale }: { readonly locale: Locale }) {
  const t = BENTO_COPY[locale];
  const m = MASTHEAD_COPY[locale];
  const pathname = usePathname();
  const { isAuthenticated } = useAuth();
  // Auth resolves on the client; the server and first paint print the way in.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const other: Locale = locale === 'he' ? 'en' : 'he';
  /** The language switch and the way in, in either bar's class. */
  const switchTo = (className: string) => (
    <Link
      href={localeSwitchPath(pathname ?? localePath(locale), other)}
      className={className}
      hrefLang={other}
      lang={other}
      aria-label={m.switchLabel}
    >
      {m.switchLabel}
    </Link>
  );
  const wayIn = (className: string) =>
    mounted && isAuthenticated ? (
      <AccountCluster locale={locale} classes={ACCOUNT_CLASSES} />
    ) : (
      <Link href={`${localePrefix(locale)}/sign-in`} className={className}>
        {m.signIn}
      </Link>
    );

  // A page that opens on the vote desk carries its own live line: the bar
  // folds to the wordmark, the menu and the way in (docs/HOME_VOTE_DESK.md §2).
  if (isQuietChromePath(pathname ?? localePath(locale))) {
    return (
      <header className={`${styles.bar} ${styles.barQuiet}`}>
        {/* The app icon's mark, the favicon's own picture, at the bar's height. */}
        <Link href={localePath(locale)} className={styles.logoLink} aria-label={m.homeAriaLabel}>
          <Image
            src={LOGO.src}
            width={LOGO.size}
            height={LOGO.size}
            sizes="2.5rem"
            alt=""
            priority
            className={styles.logoMark}
          />
        </Link>
        <nav className={styles.barQuietNav} aria-label={m.mainNavAriaLabel}>
          <MoreMenu locale={locale} classes={QUIET_MORE_CLASSES} label={t.menu} lead={m.nav} />
        </nav>
        <div className={styles.barTools}>
          {switchTo(styles.control)}
          {wayIn(`${styles.control} ${styles.controlPrimary}`)}
        </div>
      </header>
    );
  }

  return (
    <header className={styles.bar}>
      <Link href={localePath(locale)} className={styles.wordmark} aria-label={m.homeAriaLabel}>
        <span className={styles.wordmarkGlyph} aria-hidden />
        {m.wordmark}.
      </Link>

      <nav className={styles.barNav} aria-label={m.mainNavAriaLabel}>
        <a href={LIVE_PULSE_HASH} className={`${styles.navPill} ${styles.pulse}`}>
          <span className={styles.pulseDot} aria-hidden />
          {m.livePulse}
        </a>
        <ul className={styles.barPills}>
          {m.nav.map((item) => (
            <li key={item.href}>
              <Link href={navHref(locale, item.href)} className={styles.navPill}>
                {item.label}
              </Link>
            </li>
          ))}
        </ul>
        <MoreMenu locale={locale} classes={MORE_CLASSES} label={t.menu} lead={m.nav} />
      </nav>

      <div className={styles.barTools}>
        <TownFinder locale={locale} href={navHref(locale, t.searchHref)} className={styles.search}>
          <span className={styles.searchRing} aria-hidden />
          <span className={styles.searchText}>{t.search}</span>
          <Arrow className={styles.searchGo} />
        </TownFinder>
        <LiveToggle label={t.liveToggle} className={styles.roundButton} />
        <PrintToggle label={t.printToggle} className={styles.roundButton} />
        {switchTo(styles.roundButton)}
        {wayIn(styles.signIn)}
      </div>
      <LivePulse locale={locale} />
    </header>
  );
}
