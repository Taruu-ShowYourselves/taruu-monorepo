'use client';

import Link from 'next/link';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { press } from '@sync/design-tokens/press';
import { CIVIC_CATEGORY_LABELS } from '@sync/shared';
import { BENTO_COPY } from '@sync/civic/press/Bento.copy';
import { HEARD_COPY } from '@sync/civic/press/Heard.copy';
import { LEDGER_COPY, READOUT_KEYS } from '@sync/civic/press/Ledger.copy';
import { pointForMunicipality } from '@sync/civic/press/israel-map';
import { legendOf, MARK_STATES, marksOfTowns, type MapMark } from '@sync/civic/press/map-marks';
import { countOf, formatAgo, formatCivicTime } from '@sync/civic/living-consensus/civic-format';
import { isLedger, type Ledger, type LedgerReadout as LedgerReadoutFigures } from '@sync/civic/living-consensus/ledger';
import { reconnectDelayMs } from '@sync/civic/living-consensus/live';
import { LEDGER } from '@sync/civic/living-consensus/params';
import { navHref, type Locale } from '@/lib/i18n';
import { useHeld } from '@/hooks/useLivePause';
import { CountUp } from '@/components/press/bento/CountUp';
import { MapField, MapGlyph } from '@/components/press/bento/MapField';
import { Mark, pulseDotClass, Readout } from '@/components/press/bento/parts';
import { MunicipalityLink } from '@/components/uikit/municipality-link';
import { useMotionAllowed } from '@/components/press/bento/motion';
import styles from './Home.module.css';

/** The page's one live reading, and the way a nested surface lays its server reading in. */
interface LedgerHold {
  readonly ledger: Ledger | null;
  /** The last poll failed: the reading held is the last one, not the latest. */
  readonly failed: boolean;
  /** Lays a reading in while the hold has none; never over one it holds. */
  readonly seed: (reading: Ledger) => void;
}

// Undefined is "no provider here"; a provider with no reading yet holds null.
const LedgerContext = createContext<LedgerHold | undefined>(undefined);

/** The page's one live reading; null while there is none. */
export const useLedger = (): Ledger | null => useContext(LedgerContext)?.ledger ?? null;

/** Whether the last poll failed, so a surface can say its reading is the last one. */
export const useLedgerFailed = (): boolean => useContext(LedgerContext)?.failed ?? false;

/** The wait before the next reading: the poll's length, doubled per failure up to its cap. */
const nextReadMs = (failures: number): number =>
  reconnectDelayMs(failures, {
    baseMs: LEDGER.pollSeconds * 1000,
    maxMs: LEDGER.pollMaxSeconds * 1000,
  });

/** The later of two readings by when each was taken; the held one when it is not older. */
const later = (held: Ledger | null, next: Ledger): Ledger =>
  held !== null && Date.parse(held.at) >= Date.parse(next.at) ? held : next;

/**
 * One live reading of the ledger for everything inside it
 * (docs/SITE_BENTO_LIVE.md §3): the server's reading first, then
 * `/api/ledger` every `LEDGER.pollSeconds` while the tab is visible, read
 * again on return, and twice as long after each failure. A failed or
 * malformed read keeps the last reading, and a reading older than the one
 * held never replaces it; with no reading at all the first read goes out
 * at once.
 *
 * There is one per page: the chrome holds it, and a surface that wraps itself
 * in its own `LiveLedger` with a server reading adopts the chrome's, printing
 * its server reading until the chrome has one and laying it in if the chrome
 * has none yet. So the ticker, the page and the events dialog read one
 * reading, polled once.
 */
export function LiveLedger({
  initial,
  children,
}: {
  readonly initial: Ledger | null;
  readonly children: ReactNode;
}) {
  const outer = useContext(LedgerContext);
  return outer ? (
    <AdoptedLedger outer={outer} initial={initial}>
      {children}
    </AdoptedLedger>
  ) : (
    <OwnedLedger initial={initial}>{children}</OwnedLedger>
  );
}

/** A surface inside a page's reading: it prints the page's, its own server reading until there is one. */
function AdoptedLedger({
  outer,
  initial,
  children,
}: {
  readonly outer: LedgerHold;
  readonly initial: Ledger | null;
  readonly children: ReactNode;
}) {
  const { ledger, seed } = outer;
  useEffect(() => {
    if (initial) seed(initial);
  }, [initial, seed]);
  const hold = useMemo(
    () => ({ ledger: ledger ?? initial, seed, failed: outer.failed }),
    [ledger, initial, seed, outer.failed]
  );
  return <LedgerContext.Provider value={hold}>{children}</LedgerContext.Provider>;
}

/** The page's reading: held here and polled from here alone. */
function OwnedLedger({ initial, children }: { readonly initial: Ledger | null; readonly children: ReactNode }) {
  const [ledger, setLedger] = useState(initial);
  const [failed, setFailed] = useState(false);
  // Whether it opened with no reading: fixed at mount, like the reading it replaces.
  const [startsEmpty] = useState(initial === null);
  // A surface's server reading laid in before the first read went out.
  const seeded = useRef(false);
  const seed = useCallback((reading: Ledger) => {
    seeded.current = true;
    setLedger((held) => held ?? reading);
  }, []);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let failures = 0;
    let live = true;
    const schedule = (ms: number) => {
      clearTimeout(timer);
      timer = setTimeout(read, ms);
    };
    async function read() {
      if (document.hidden) return;
      try {
        const response = await fetch('/api/ledger', { cache: 'no-store' });
        const body: unknown = response.ok ? await response.json() : null;
        if (!isLedger(body)) throw new Error('not a ledger reading');
        failures = 0;
        if (live) {
          setFailed(false);
          setLedger((held) => later(held, body));
        }
      } catch {
        failures += 1;
        if (live) setFailed(true);
      }
      if (live) schedule(nextReadMs(failures));
    }
    const onVisibility = () => {
      if (document.hidden) clearTimeout(timer);
      else schedule(0);
    };
    // A nested surface's effect runs before this one, so a seeded page waits a poll.
    schedule(startsEmpty && !seeded.current ? 0 : nextReadMs(0));
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      live = false;
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [startsEmpty]);

  // The reader's pause holds the reading every surface prints, and whether
  // it failed (`useLivePause`).
  const shown = useHeld({ ledger, failed });
  const hold = useMemo(
    () => ({ ledger: shown.ledger, seed, failed: shown.failed }),
    [shown.ledger, seed, shown.failed]
  );
  return <LedgerContext.Provider value={hold}>{children}</LedgerContext.Provider>;
}

/** One figure of the reading, counting to the latest; said unread while there is no reading. */
export function LedgerFigure({
  field,
  locale,
}: {
  readonly field: keyof LedgerReadoutFigures;
  readonly locale: Locale;
}) {
  const ledger = useLedger();
  return (
    <CountUp value={ledger ? ledger.readout[field] : null} locale={locale} withheld={BENTO_COPY[locale].unread} />
  );
}

/** The readout's figures, each counting to the latest reading. */
export function LedgerReadout({ locale }: { readonly locale: Locale }) {
  const ledger = useLedger();
  const t = LEDGER_COPY[locale];
  const bento = BENTO_COPY[locale];
  if (!ledger) return <p className={styles.empty}>{bento.unreadable}</p>;
  return (
    <Readout
      rows={READOUT_KEYS.map((key) => ({
        key,
        label: t.readout[key],
        figure: <CountUp value={ledger.readout[key]} locale={locale} withheld={bento.withheld} />,
      }))}
    />
  );
}

const marksOf = (ledger: Ledger | null): readonly MapMark[] | null =>
  ledger ? marksOfTowns(ledger.towns, pointForMunicipality) : null;

/** The country, every town the reading names marked by what it holds. */
export function LedgerMap({ locale }: { readonly locale: Locale }) {
  const ledger = useLedger();
  const t = LEDGER_COPY[locale];
  const labelOf = (mark: MapMark): string =>
    [
      mark.name,
      ...MARK_STATES.filter((state) => mark[state] > 0).map(
        (state) => `${t.states[state]}: ${countOf(mark[state], locale).text}`
      ),
    ].join(' · ');
  return (
    <MapField
      locale={locale}
      marks={marksOf(ledger)}
      alt={t.mapAlt}
      labelOf={labelOf}
      emptyLabel={t.mapEmpty}
      unreadableLabel={BENTO_COPY[locale].unreadable}
      named={1}
    />
  );
}

/**
 * The reading's clock (docs/HOME_SHEETS.md §3.6): the live flag and the hour
 * the reading was taken, and how often it is read again; while polls fail,
 * the last reading's hour, said as the last one. It vouches for the
 * ledger's figures only: a figure the page printed carries its own time.
 */
export function LedgerClock({ locale }: { readonly locale: Locale }) {
  const ledger = useLedger();
  const failed = useLedgerFailed();
  const t = LEDGER_COPY[locale];
  const time = ledger ? formatCivicTime(ledger.at, locale) : null;
  if (!ledger || !time) return <p className={styles.empty}>{BENTO_COPY[locale].unreadable}</p>;
  return (
    <p className={styles.clock} data-failed={failed ? '' : undefined}>
      {failed ? null : (
        <span className={styles.clockFlag}>
          <i className={pulseDotClass} aria-hidden />
          {t.ticker.flag}
        </span>
      )}
      <time dateTime={ledger.at} className={styles.stamp}>
        {failed ? t.lastReading(time) : time}
      </time>
      <span className={styles.clockPace}>{t.pace(countOf(LEDGER.pollSeconds, locale))}</span>
    </p>
  );
}

/** When the reading was taken, on the civic clock. */
export function LedgerStamp({ locale }: { readonly locale: Locale }) {
  const ledger = useLedger();
  const time = ledger ? formatCivicTime(ledger.at, locale) : null;
  if (!ledger || !time) return null;
  return (
    <time dateTime={ledger.at} className={styles.stamp}>
      {LEDGER_COPY[locale].updated(time)}
    </time>
  );
}

/** For each state, how many towns on the map show it. */
export function LedgerLegend({ locale }: { readonly locale: Locale }) {
  const marks = marksOf(useLedger());
  if (!marks) return null;
  const t = LEDGER_COPY[locale];
  const legend = legendOf(marks);
  return (
    <ul className={styles.legend}>
      {MARK_STATES.map((state) => (
        <li key={state} className={styles.legendItem} data-legend={state} data-count={legend[state]}>
          <MapGlyph states={[state]} />
          <span>{t.states[state]}</span>
          <span className={styles.legendFigure}>{t.towns(countOf(legend[state], locale))}</span>
        </li>
      ))}
    </ul>
  );
}

/** The newest topics heard, entering at the top as each reading brings them. */
export function LedgerDispatch({ locale }: { readonly locale: Locale }) {
  const ledger = useLedger();
  const allowed = useMotionAllowed();
  const t = LEDGER_COPY[locale];
  if (!ledger) return <p className={styles.empty}>{BENTO_COPY[locale].unreadable}</p>;
  if (ledger.dispatch.length === 0) return <p className={styles.empty}>{t.dispatchEmpty}</p>;
  const at = Date.parse(ledger.at);
  const enter = {
    duration: press.motion.durationRevealMs / 1000,
    ease: press.motion.ease,
  };
  return (
    <ol className={styles.dispatchList}>
      <AnimatePresence initial={false}>
        {ledger.dispatch.map((topic) => (
          <motion.li
            key={topic.id}
            className={styles.dispatchItem}
            layout={allowed ? 'position' : false}
            initial={allowed ? { opacity: 0, y: '-0.5rem' } : false}
            animate={{ opacity: 1, y: 0 }}
            exit={allowed ? { opacity: 0 } : { opacity: 0, transition: { duration: 0 } }}
            transition={allowed ? enter : { duration: 0 }}
          >
            <p className={styles.dispatchTitle}>{topic.title}</p>
            <p className={styles.dispatchMeta}>
              <MunicipalityLink name={topic.town} locale={locale} className={styles.dispatchTown} />
              {topic.category ? <span>{CIVIC_CATEGORY_LABELS[topic.category][locale]}</span> : null}
              <span>{HEARD_COPY[locale].reactions(countOf(topic.reactions, locale))}</span>
              <time dateTime={topic.heardAt}>{formatAgo(topic.heardAt, at, locale)}</time>
            </p>
          </motion.li>
        ))}
      </AnimatePresence>
    </ol>
  );
}

/** The closed record's count and its link. */
export function LedgerClosed({ locale }: { readonly locale: Locale }) {
  const ledger = useLedger();
  if (!ledger) return null;
  const t = LEDGER_COPY[locale];
  return (
    <p className={styles.closedLine}>
      <Mark n={8} />
      <span>{t.closed(countOf(ledger.readout.votesClosed, locale))}</span>
      <Link href={navHref(locale, t.record.href)} className={styles.closedLink}>
        {t.record.label}
      </Link>
    </p>
  );
}
