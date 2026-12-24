'use client';

import Link from 'next/link';
import { APP_JOIN_COPY } from '@sync/civic/press/AppJoin.copy';
import { PhoneGlyph } from '@/components/press/chrome/glyphs';
import { useSignInHere } from '@/components/press/chrome/useSignInHere';
import { memberOf } from '@/hooks/member-session';
import { useMemberSession } from '@/hooks/useMemberSession';
import { navHref, type Locale } from '@/lib/i18n';
import { guestNotes, JOIN_TITLE_ID, memberNotes, type JoinReading } from './app-join';
import { LockScreen } from './LockScreen';
import styles from './AppJoin.module.css';

interface JoinPanelProps {
  readonly locale: Locale;
  readonly reading: JoinReading;
  /** The instant the page was printed: what the notifications' times are said against. */
  readonly printedAt: number;
}

/**
 * The join section's words and the app beside them (docs/HOME_CANVAS_BUILD.md
 * §4.6, §4.0): a client island, since only the browser knows the session.
 * The server and the first client render print the guest's section; a
 * member's then takes its place - their greeting, their two ways on and the
 * notifications their reads back. From the desk's width up the phone sets
 * the panel's height, so the swap moves nothing.
 * Sign-up happens in the app, so the guest's one call is the download page;
 * a returning reader signs in with Google here, or on the sign-in page
 * without script.
 */
export function JoinPanel({ locale, reading, printedAt }: JoinPanelProps) {
  const t = APP_JOIN_COPY[locale];
  // The reader as every island decides it (useMemberSession): the guest's section until the
  // session has landed, so the cached page and the hydrated one agree and the bar swaps with it.
  const member = memberOf(useMemberSession());
  const signIn = useSignInHere(locale);

  const notes =
    member === null
      ? guestNotes(reading, t, locale, printedAt)
      : memberNotes({ municipality: member.municipality ?? '' }, reading, t);

  return (
    <>
      <div className={styles.words}>
        {member === null ? null : (
          <p className={styles.greeting}>{t.member.greeting(member.firstName?.trim() ?? '')}</p>
        )}
        <h2 id={JOIN_TITLE_ID} className={styles.title}>
          {t.title}
        </h2>
        <p className={styles.lede}>{t.lede}</p>
        {member === null ? (
          <div className={styles.actions}>
            <Link href={navHref(locale, t.app.href)} className={styles.call}>
              <PhoneGlyph className={styles.glyph} />
              {t.app.label}
            </Link>
            <p className={styles.free}>
              {t.free}{' '}
              <a href={signIn.href} className={styles.inline} onClick={signIn.onClick}>
                {t.signIn.label}
              </a>
            </p>
          </div>
        ) : (
          <div className={`${styles.actions} ${styles.memberActions}`}>
            <Link
              href={navHref(locale, t.member.votes.href)}
              className={`${styles.call} ${styles.callInk}`}
            >
              {t.member.votes.label}
            </Link>
            <Link href={navHref(locale, t.member.settings.href)} className={styles.onward}>
              {t.member.settings.label}
            </Link>
          </div>
        )}
      </div>
      <LockScreen locale={locale} copy={t.phone} notes={notes} />
    </>
  );
}
