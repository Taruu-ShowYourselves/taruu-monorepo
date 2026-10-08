'use client';

import Link from 'next/link';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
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
import { CountUp } from '@/components/press/bento/CountUp';
import { MapField, MapGlyph } from '@/components/press/bento/MapField';
import { Mark } from '@/components/press/bento/parts';
import { MunicipalityLink } from '@/components/uikit/municipality-link';
import { useMotionAllowed } from '@/components/press/bento/motion';
import styles from './Home.module.css';

const LedgerContext = createContext<Ledger | null>(null);

const useLedger = (): Ledger | null => useContext(LedgerContext);

/** The wait before the next reading: the poll's length, doubled per failure up to its cap. */
const nextReadMs = (failures: number): number =>
  reconnectDelayMs(failures, {
    baseMs: LEDGER.pollSeconds * 1000,
    maxMs: LEDGER.pollMaxSeconds * 1000,
  });

/**
 * One live reading of the ledger for everything inside it
 * (docs/SITE_BENTO_LIVE.md §3): the server's reading first, then
 * `/api/ledger` every `LEDGER.pollSeconds` while the tab is visible, read
 * again on return, and twice as long after each failure. A failed or
 * malformed read keeps the last reading; with no reading at all (the server
 * could not take one, or a surface opened without one) the first read goes
 * out at once.
 */
export function LiveLedger({
  initial,
  children,
}: {
  readonly initial: Ledger | null;
  readonly children: ReactNode;
}) {
  const [ledger, setLedger] = useState(initial);
  // Whether it opened with no reading: fixed at mount, like the reading it replaces.
  const [startsEmpty] = useState(initial === null);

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
        if (live) setLedger((held) => (held?.at === body.at ? held : body));
      } catch {
        failures += 1;
      }
      if (live) schedule(nextReadMs(failures));
    }
    const onVisibility = () => {
      if (document.hidden) clearTimeout(timer);
      else schedule(0);
    };
    schedule(startsEmpty ? 0 : nextReadMs(0));
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      live = false;
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [startsEmpty]);

  return <LedgerContext.Provider value={ledger}>{children}</LedgerContext.Provider>;
}

/** One figure of the reading, counting to the latest; withheld while there is no reading. */
export function LedgerFigure({
  field,
  locale,
}: {
  readonly field: keyof LedgerReadoutFigures;
  readonly locale: Locale;
}) {
  const ledger = useLedger();
  return (
    <CountUp value={ledger ? ledger.readout[field] : null} locale={locale} withheld={BENTO_COPY[locale].withheld} />
  );
}

/** The readout's figures, each counting to the latest reading. */
export function LedgerReadout({ locale }: { readonly locale: Locale }) {
  const ledger = useLedger();
  const t = LEDGER_COPY[locale];
  const bento = BENTO_COPY[locale];
  if (!ledger) return <p className={styles.empty}>{bento.unreadable}</p>;
  return (
    <dl className={styles.readoutList}>
      {READOUT_KEYS.map((key) => (
        <div key={key} className={styles.readoutItem}>
          <dt className={styles.readoutLabel}>{t.readout[key]}</dt>
          <dd className={styles.readoutFigure}>
            <CountUp value={ledger.readout[key]} locale={locale} withheld={bento.withheld} />
          </dd>
        </div>
      ))}
    </dl>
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
