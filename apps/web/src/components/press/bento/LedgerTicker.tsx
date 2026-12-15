'use client';

import type { CSSProperties } from 'react';
import { LEDGER_COPY } from '@sync/civic/press/Ledger.copy';
import { tickerLinesOf } from '@sync/civic/press/ticker';
import { countOf, formatCivicDateline, formatCivicTime } from '@sync/civic/living-consensus/civic-format';
import { usePathname } from 'next/navigation';
import { isQuietChromePath } from '@sync/civic/press/home-running-order';
import { localePath, type Locale } from '@/lib/i18n';
import { useLedger } from '@/components/press/home/LiveLedger';
import styles from './Bento.module.css';

/**
 * The chrome's strip under the bar (docs/SITE_BENTO_LIVE.md §3): the day and
 * the hour of the page's live reading as its dateline and edition, then the
 * reading's own lines running past (`tickerLinesOf`). Every word is the
 * reading's; until there is one the strip holds its place, empty. The lines
 * run for a reader who has not asked for less motion, in the design print;
 * otherwise they sit still and scroll by hand.
 */
export function LedgerTicker({ locale }: { readonly locale: Locale }) {
  const ledger = useLedger();
  const t = LEDGER_COPY[locale].ticker;
  const lines = ledger ? tickerLinesOf(ledger, locale) : [];
  const day = ledger ? formatCivicDateline(ledger.at, locale) : null;
  const time = ledger ? formatCivicTime(ledger.at, locale) : null;
  const pathname = usePathname();

  // A page that opens on the vote desk prints its own live line instead.
  if (isQuietChromePath(pathname ?? localePath(locale))) return null;
  return (
    <div className={styles.ticker} role="marquee" aria-label={t.label} aria-busy={ledger === null}>
      <span className={styles.tickerFlag}>
        <span className={styles.pulseDot} aria-hidden />
        {t.flag}
      </span>
      {day ? (
        <time className={styles.tickerDate} dateTime={ledger?.at}>
          {day}
          {time ? <span className={styles.tickerEdition}>{t.edition(time)}</span> : null}
        </time>
      ) : null}
      <div className={styles.tickerView}>
        <ul className={styles.tickerTrack} style={{ '--ticker-lines': lines.length } as CSSProperties}>
          {/* The second run only closes the loop; a screen reader hears each line once. */}
          {[0, 1].flatMap((run) =>
            lines.map((line, index) => (
              <li key={`${run}-${index}`} className={styles.tickerLine} aria-hidden={run === 1 || undefined}>
                {line}
              </li>
            ))
          )}
        </ul>
      </div>
    </div>
  );
}

/**
 * The ballot box as the page's live reading finds it, beside the foot's ask:
 * how many votes are open now, or that none is. Only the flag prints until
 * there is a reading.
 */
export function LedgerOpenFlag({ locale, className }: { readonly locale: Locale; readonly className?: string }) {
  const ledger = useLedger();
  const t = LEDGER_COPY[locale].ticker;
  return (
    <span className={className}>
      {ledger ? `${t.open(countOf(ledger.readout.votesOpen, locale))} · ${t.flag}` : t.flag}
    </span>
  );
}
