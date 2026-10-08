'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { Locale } from '@/lib/i18n';
import styles from './FrontPageLead.module.css';

/** The slice of /api/stats/network this rail prints. */
interface NetworkStats {
  activeVotes: number;
  totalVoters: number;
  municipalitiesInDatabase: number;
  facebookGroups: number;
  updatedAt: string;
}

/** Server-counted split of the same active ledger the desks below print. */
export interface LedgerSeed {
  local: number;
  national: number;
}

/** What a rail row can read: a live network figure or a seeded scope count. */
type RowKey = keyof Omit<NetworkStats, 'updatedAt'> | keyof LedgerSeed;

type LedgerState =
  | { phase: 'loading' }
  | { phase: 'error' }
  | { phase: 'ready'; stats: NetworkStats };

interface LedgerCopy {
  title: string;
  liveLabel: string;
  rows: { key: RowKey; label: string; note: string }[];
  empty: string;
  error: string;
  retry: string;
  stamp: (time: string) => string;
  loadingLabel: string;
  /** Printed for a figure that could not be read. */
  withheld: string;
}

const COPY: Record<Locale, LedgerCopy> = {
  he: {
    title: 'המונה החי',
    liveLabel: 'משדר',
    rows: [
      { key: 'local', label: 'נושאים ברשויות', note: 'הצבעות מקומיות פתוחות עכשיו' },
      { key: 'national', label: 'נושאים בכנסת', note: 'על שולחן הכנסת, פתוחים להצבעה' },
      { key: 'municipalitiesInDatabase', label: 'רשויות במפה', note: 'כל הארץ, לא פיילוט' },
      { key: 'totalVoters', label: 'קולות מאומתים', note: 'זהות ומיקום, קול אחד לתושב' },
    ],
    empty: 'המונה נפתח ברגע שנפתח הנושא הראשון ביישוב שלך.',
    error: 'המונה לא נענה. הנתונים חוזרים ברגע שהחיבור חוזר.',
    retry: 'נסו שוב',
    stamp: (time) => `עודכן ${time} · נקרא מחדש כל 30 שניות`,
    loadingLabel: 'קורא את המונה',
    withheld: '–',
  },
  en: {
    title: 'The live count',
    liveLabel: 'On air',
    rows: [
      { key: 'local', label: 'Topics in authorities', note: 'Local votes open right now' },
      { key: 'national', label: 'Topics in the Knesset', note: 'On the national agenda, open to vote' },
      { key: 'municipalitiesInDatabase', label: 'Authorities mapped', note: 'Nationwide, not a pilot' },
      { key: 'totalVoters', label: 'Verified voices', note: 'Identity and place, one per resident' },
    ],
    empty: 'The count opens the moment the first topic opens in your town.',
    error: 'The count did not answer. Figures return when the connection does.',
    retry: 'Try again',
    stamp: (time) => `Updated ${time} · re-read every 30s`,
    loadingLabel: 'Reading the count',
    withheld: '–',
  },
};

const POLL_MS = 30_000;

/**
 * Figures that stand at zero sink to the foot of the rail.
 *
 * The order is otherwise the one the copy declares. A count whose second line
 * reads 0 spends the credibility the rail exists to build - and on a page
 * being measured for conversion, that is the whole page. Nothing is hidden:
 * a zero is still printed, just after the figures that are not.
 */
function orderByEvidence(
  rows: LedgerCopy['rows'],
  read: (key: RowKey) => number
): LedgerCopy['rows'] {
  return rows
    .map((row, index) => ({ row, index, zero: read(row.key) === 0 }))
    .sort((a, b) => Number(a.zero) - Number(b.zero) || a.index - b.index)
    .map((entry) => entry.row);
}

/**
 * The front page's evidence rail: four live figures, hairline-separated,
 * no card around them.
 *
 * It is the only client component on the variant's lead, and it owns all
 * three states the section can be in - reading, unreachable, and empty
 * (a network with nothing open yet is a real state, not a bug).
 */
export function LiveLedger({
  locale = 'he',
  seed,
}: {
  locale?: Locale;
  /** Null when the ledger could not be read: the scope rows are withheld. */
  seed: LedgerSeed | null;
}) {
  const t = COPY[locale];
  const [state, setState] = useState<LedgerState>({ phase: 'loading' });
  const abortRef = useRef<AbortController | null>(null);

  const read = useCallback(async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const res = await fetch('/api/stats/network', { signal: controller.signal });
      if (!res.ok) throw new Error(String(res.status));
      const data = (await res.json()) as { stats?: NetworkStats };
      if (!data.stats) throw new Error('empty');
      setState({ phase: 'ready', stats: data.stats });
    } catch (error) {
      if ((error as Error)?.name === 'AbortError') return;
      // Keep the last good figures on screen rather than blanking a rail the
      // reader is mid-sentence with; only a cold failure prints the notice.
      setState((prev) => (prev.phase === 'ready' ? prev : { phase: 'error' }));
    }
  }, []);

  useEffect(() => {
    read();
    const timer = setInterval(read, POLL_MS);
    return () => {
      clearInterval(timer);
      abortRef.current?.abort();
    };
  }, [read]);

  // Scope counts are server-rendered and revalidate with the page; only the
  // network figures come from the poll.
  const readFigure = (key: RowKey, stats: NetworkStats): number | null =>
    key === 'local' || key === 'national' ? (seed?.[key] ?? null) : (stats[key] ?? null);

  const numbers = new Intl.NumberFormat(locale === 'he' ? 'he-IL' : 'en-US');
  const clock = new Intl.DateTimeFormat(locale === 'he' ? 'he-IL' : 'en-US', {
    hour: '2-digit',
    minute: '2-digit',
  });

  return (
    /* Deliberately not aria-live: the stamp changes on every 30s poll, so a
       live region would re-read the entire rail to a screen reader twice a
       minute. The failure notice announces itself (role="status"); the
       figures are evidence beside the claim, not an alert. */
    <aside className={styles.ledger} aria-busy={state.phase === 'loading'}>
      <header className={styles.ledgerHead}>
        <h2 className={styles.ledgerTitle}>{t.title}</h2>
        {/* Nothing is on air while the count is unreachable - saying so
            anyway is the one lie a live rail must not tell. */}
        {state.phase !== 'error' && (
          <span className={styles.onAir}>
            <i className={styles.onAirDot} aria-hidden />
            {t.liveLabel}
          </span>
        )}
      </header>

      {state.phase === 'loading' && (
        <ul className={styles.rows}>
          <li className={styles.srOnly}>{t.loadingLabel}</li>
          {t.rows.map((row, index) => (
            <li key={row.key} className={styles.row} style={{ '--i': index } as React.CSSProperties}>
              <span className={`${styles.skeletonValue} ${styles.skeleton}`} aria-hidden />
              <span className={`${styles.skeletonLabel} ${styles.skeleton}`} aria-hidden />
            </li>
          ))}
        </ul>
      )}

      {state.phase === 'error' && (
        <div className={styles.ledgerNotice} role="status">
          <p className={styles.noticeText}>{t.error}</p>
          <button type="button" className={styles.retry} onClick={read}>
            {t.retry}
          </button>
        </div>
      )}

      {state.phase === 'ready' && (
        <>
          <ul className={styles.rows}>
            {/* A withheld figure orders as no evidence; it prints as withheld below. */}
            {orderByEvidence(t.rows, (key) => readFigure(key, state.stats) ?? 0).map((row, index) => (
              <li key={row.key} className={styles.row} style={{ '--i': index } as React.CSSProperties}>
                <span className={styles.value}>
                  {(() => {
                    const figure = readFigure(row.key, state.stats);
                    return figure === null ? t.withheld : numbers.format(figure);
                  })()}
                </span>
                <span className={styles.rowLabel}>
                  {row.label}
                  <em className={styles.rowNote}>{row.note}</em>
                </span>
              </li>
            ))}
          </ul>
          {seed !== null && seed.local + seed.national === 0 && state.stats.totalVoters === 0 && (
            <p className={styles.ledgerEmpty}>{t.empty}</p>
          )}
          <p className={styles.stamp}>{t.stamp(clock.format(new Date(state.stats.updatedAt)))}</p>
        </>
      )}
    </aside>
  );
}
