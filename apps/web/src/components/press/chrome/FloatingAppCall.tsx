'use client';

import Link from 'next/link';
import { CHROME_COPY } from '@sync/civic/press/Chrome.copy';
import { navHref, type Locale } from '@/lib/i18n';
import { useMemberSession } from '@/hooks/useMemberSession';
import { APP_CALL_SPAN, type MarkerSpan } from './between-markers';
import { PhoneGlyph } from './glyphs';
import { useBetweenMarkers } from './useBetweenMarkers';
import styles from './FloatingAppCall.module.css';

interface FloatingAppCallProps {
  readonly locale: Locale;
  /** The census markers it shows between: after the desk, until the join section. */
  readonly span?: MarkerSpan;
}

/**
 * The home's floating app call (docs/HOME_CANVAS_BUILD.md §4.8): for a guest
 * only, at the reading's end corner, once the reader is past the desk and
 * until the join section comes into view (`useBetweenMarkers`), so it holds
 * whatever the composer places between them. It is held over the page and
 * out of its flow, so it never moves the layout; it prints once the session
 * is known to be a guest's, never on the server. While it shows, the page
 * keeps its height clear at the screen's foot for scrolling and focus, so it
 * never hides what the reader moves to (FloatingAppCall.module.css). Its
 * line reads for the width it prints at: from the phone on a desk, in the
 * app on a phone, where it rests compact.
 */
export function FloatingAppCall({ locale, span = APP_CALL_SPAN }: FloatingAppCallProps) {
  const between = useBetweenMarkers(span);
  const session = useMemberSession();
  const c = CHROME_COPY[locale];
  const shown = between && session.state === 'guest';

  return (
    <div className={styles.dock} data-shown={shown || undefined}>
      {shown ? (
        <Link href={navHref(locale, c.appHref)} className={styles.call}>
          <span className={styles.mark} aria-hidden="true">
            <PhoneGlyph className={styles.glyph} />
          </span>
          <span className={styles.words} data-theme="dark">
            <span className={styles.title}>
              <span className={styles.desk}>{c.float.desk}</span>
              <span className={styles.phone}>{c.float.phone}</span>
            </span>
            <span className={styles.line}>{c.float.line}</span>
          </span>
        </Link>
      ) : null}
    </div>
  );
}
