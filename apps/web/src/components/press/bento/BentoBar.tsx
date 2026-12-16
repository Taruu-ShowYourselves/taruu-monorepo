'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { BENTO_COPY } from '@sync/civic/press/Bento.copy';
import { MASTHEAD_COPY } from '@sync/civic/press/Masthead.copy';
import {
  AccountCluster,
  MoreMenu,
  type AccountClasses,
  type MoreMenuClasses,
} from '@/components/press/Masthead/navParts';
import { localePath, localePrefix, localeSwitchPath, type Locale } from '@/lib/i18n';
import { useAuth } from '@/providers/AuthProvider';
import { useBarSlotRef } from './BarSlot';
import slotStyles from './BarSlot.module.css';
import { LogoMark } from './LogoMark';
import styles from './Bento.module.css';

/** The menu: its trigger is the bar's one control, its sheet the menu's own. */
const MORE_CLASSES: MoreMenuClasses = {
  trigger: styles.control,
  caret: styles.controlCaret,
  content: styles.menuSheet,
  separator: styles.menuRule,
  label: styles.menuLabel,
  item: styles.menuItem,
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
 * The site's bar (docs/HOME_VOTE_DESK.md §2, owner direction 2026-12-15):
 * one quiet line on every page - the app icon home with the page's live
 * figure beside it (`BarSlot`), the masthead's
 * navigation under one menu, the other edition of this same page, and the
 * reader's account or the way in. Every control is the bar's one family
 * (`.control`); only the way in fills.
 */
export function BentoBar({ locale }: { readonly locale: Locale }) {
  const t = BENTO_COPY[locale];
  const m = MASTHEAD_COPY[locale];
  const pathname = usePathname();
  const { isAuthenticated } = useAuth();
  // Auth resolves on the client; the server and first paint print the way in.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const other: Locale = locale === 'he' ? 'en' : 'he';

  const slot = useBarSlotRef();

  return (
    <header className={`${styles.bar} ${styles.barQuiet}`}>
      <LogoMark href={localePath(locale)} label={m.homeAriaLabel} priority />
      <div ref={slot} className={slotStyles.slot} />
      <nav className={styles.barQuietNav} aria-label={m.mainNavAriaLabel}>
        <MoreMenu locale={locale} classes={MORE_CLASSES} label={t.menu} lead={m.nav} />
      </nav>
      <div className={styles.barTools}>
        <Link
          href={localeSwitchPath(pathname ?? localePath(locale), other)}
          className={styles.control}
          hrefLang={other}
          lang={other}
          aria-label={m.switchLabel}
        >
          {m.switchLabel}
        </Link>
        {mounted && isAuthenticated ? (
          <AccountCluster locale={locale} classes={ACCOUNT_CLASSES} />
        ) : (
          <Link
            href={`${localePrefix(locale)}/sign-in`}
            className={`${styles.control} ${styles.controlPrimary}`}
          >
            {m.signIn}
          </Link>
        )}
      </div>
    </header>
  );
}
