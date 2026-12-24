'use client';

import Link from 'next/link';
import type { UserProfile } from '@sync/shared';
import { CHROME_COPY } from '@sync/civic/press/Chrome.copy';
import { MASTHEAD_COPY } from '@sync/civic/press/Masthead.copy';
import { countOf } from '@sync/civic/living-consensus/civic-format';
import { navHref, type Locale } from '@/lib/i18n';
import { memberOf } from '@/hooks/member-session';
import { useMemberSession } from '@/hooks/useMemberSession';
import styles from '@/components/press/bento/Chrome.module.css';
import { AccountMenu } from './AccountMenu';
import { BellGlyph, CaretGlyph } from './glyphs';
import { useSignInHere } from './useSignInHere';

/**
 * The reader's end of the bar (docs/HOME_CANVAS_BUILD.md §4.0), a client island on a page the
 * server caches for every reader: a guest's way in (sign in with Google, quiet) or a member's
 * bell and account.
 *
 * Both faces stand in one cell and both are always laid out: the member's prints its own shape
 * for a guest too, hidden, so the cell is the wider of the two for every reader and the swap
 * from one to the other never moves the bar. The server and the first client render print the
 * guest's face, and so does every render while the session is pending (`useMemberSession`), so
 * the cached page and the hydrated one are the same markup; the member's face prints once the
 * session has landed. The face not in use is hidden and inert.
 */
export function AuthIsland({ locale }: { readonly locale: Locale }) {
  const member = memberOf(useMemberSession());
  const m = MASTHEAD_COPY[locale];
  const signIn = useSignInHere(locale);

  return (
    <div className={styles.island} data-session={member ? 'member' : 'guest'}>
      <div className={styles.face} data-face="guest" inert={member !== null}>
        <a
          href={signIn.href}
          className={`${styles.control} ${styles.controlQuiet}`}
          onClick={signIn.onClick}
        >
          {m.signIn}
        </a>
      </div>
      <div className={styles.face} data-face="member" inert={member === null}>
        <MemberFace locale={locale} member={member} />
      </div>
    </div>
  );
}

/**
 * The member's bell and account; for a reader who is not one, the same two boxes empty, so the
 * cell keeps the member's footprint. On a narrow bar the bell folds into the account's menu and
 * the account to its photo (Chrome.module.css `.barWide`).
 */
function MemberFace({
  locale,
  member,
}: {
  readonly locale: Locale;
  readonly member: UserProfile | null;
}) {
  if (member === null) {
    return (
      <>
        <span className={`${styles.bell} ${styles.barWide}`} />
        <span className={styles.account}>
          <span className={styles.avatar} />
          <CaretGlyph className={`${styles.accountCaret} ${styles.barWide}`} />
        </span>
      </>
    );
  }
  return (
    <>
      <Bell locale={locale} unread={null} />
      <AccountMenu locale={locale} user={member} />
    </>
  );
}

/**
 * The member's notifications. The count is an authenticated read of its own
 * (docs/HOME_CANVAS_BUILD.md §4.0); until that read exists the bell prints without one
 * (`unread` null). The count sits over the bell's corner, out of the flow, so its arrival never
 * moves the bar.
 */
function Bell({ locale, unread }: { readonly locale: Locale; readonly unread: number | null }) {
  const c = CHROME_COPY[locale];
  const count = unread !== null && unread > 0 ? countOf(unread, locale).text : null;
  return (
    <Link
      href={navHref(locale, c.notificationsHref)}
      className={`${styles.bell} ${styles.barWide}`}
      aria-label={count === null ? c.notifications : `${c.notifications}: ${count}`}
    >
      <BellGlyph className={styles.controlGlyph} />
      {count !== null ? (
        <span className={styles.bellCount} aria-hidden="true">
          {count}
        </span>
      ) : null}
    </Link>
  );
}
