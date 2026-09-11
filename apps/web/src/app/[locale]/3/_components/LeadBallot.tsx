'use client';

import {
  memo,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
  type CSSProperties,
} from 'react';
import { MunicipalityLink } from '@/components/uikit/municipality-link';
import { NewsButton } from '@/components/press/NewsButton';
import { useReducedMotion } from '@/hooks';
import type { Locale } from '@/lib/i18n';
import { sideHref, type Ballot, type BallotSide } from '../_lib/ballot';
import styles from './LeadBallot.module.css';

interface LeadCopy {
  kicker: string;
  deck: string;
  scopeLocal: (city: string) => string;
  scopeNational: string;
  stepsLabel: string;
  steps: [string, string][];
  sidesAria: string;
  yourVote: string;
  countOf: (n: number) => string;
  previewNote: string;
  ctaOpen: string;
  ctaContinue: string;
  arrow: string;
  totalOf: (n: number) => string;
  noBallotsYet: string;
  railIssue: string;
  railArena: string;
  railCloses: string;
  railBallots: string;
  railHeat: string;
  daysOf: (n: number) => string;
  heatOf: (n: number) => string;
  heatUnmeasured: string;
  foldOf: (n: number) => string;
  foldNone: string;
}

const COPY: Record<Locale, LeadCopy> = {
  he: {
    kicker: 'הצבעה חיה',
    /* The one sentence the page owes a stranger. Action-first is not
       context-never: without this the first screen is an unknown site asking
       for a vote on rodent control. */
    deck: 'כאן מודדים את עמדת הרוב האזרחי בנושאים שעל שולחן הרשות והכנסת - ומראים אותה למי שאמור לייצג אתכם.',
    scopeLocal: (city) => `נושא מקומי · ${city}`,
    scopeNational: 'נושא ארצי · כנסת ישראל',
    stepsLabel: 'מה קורה כשבוחרים צד',
    steps: [
      ['בוחרים צד', 'כאן, עכשיו'],
      ['מאמתים זהות ו-GPS', 'פעם אחת, בהרשמה'],
      ['הקול נחתם ונספר', 'בבלוקצ׳יין · בלתי ניתן לזיוף'],
    ],
    sidesAria: 'בחירת צד',
    yourVote: '+ הקול שלך',
    countOf: (n) => `${n.toLocaleString('he-IL')} קולות`,
    previewNote: 'זו תצוגה מקדימה. הקול נחתם בעמוד ההצבעה.',
    ctaOpen: 'הצביעו · VOTE',
    ctaContinue: 'המשיכו להצבעה',
    arrow: '←',
    totalOf: (n) => `${n.toLocaleString('he-IL')} קולות נספרו`,
    noBallotsYet: 'אף אחד עוד לא הצביע - הקול הראשון מזיז הכי הרבה',
    railIssue: 'הגיליון',
    railArena: 'הזירה',
    railCloses: 'נסגר בעוד',
    railBallots: 'קולות עד כה',
    railHeat: 'חום ציבורי',
    daysOf: (n) => (n === 0 ? 'היום' : n === 1 ? 'יום' : `${n} ימים`),
    heatOf: (n) => `${n}/100`,
    heatUnmeasured: 'לא נמדד',
    foldOf: (n) => `עוד ${n} נושאים פתוחים`,
    foldNone: 'זה הנושא הפתוח היחיד כרגע',
  },
  en: {
    kicker: 'Live vote',
    deck: 'This is where the civic majority\u2019s position on what sits before your council and the Knesset gets measured - and shown to the people meant to represent you.',
    scopeLocal: (city) => `Local topic · ${city}`,
    scopeNational: 'National topic · the Knesset',
    stepsLabel: 'What happens when you pick a side',
    steps: [
      ['Pick a side', 'here, now'],
      ['Verify identity and GPS', 'once, at sign-up'],
      ['The ballot is signed and counted', 'on-chain · tamper-proof'],
    ],
    sidesAria: 'Pick a side',
    yourVote: '+ your vote',
    countOf: (n) => `${n.toLocaleString('en-US')} votes`,
    previewNote: 'This is a preview. The ballot is signed on the vote page.',
    ctaOpen: 'VOTE',
    ctaContinue: 'Continue to the vote',
    arrow: '→',
    totalOf: (n) => `${n.toLocaleString('en-US')} votes counted`,
    noBallotsYet: 'Nobody has voted yet - the first ballot moves it furthest',
    railIssue: 'Issue',
    railArena: 'Arena',
    railCloses: 'Closes in',
    railBallots: 'Votes so far',
    railHeat: 'Public heat',
    daysOf: (n) => (n === 0 ? 'today' : n === 1 ? '1 day' : `${n} days`),
    heatOf: (n) => `${n}/100`,
    heatUnmeasured: 'Unmeasured',
    foldOf: (n) => `${n} more topics open`,
    foldNone: 'This is the only topic open right now',
  },
};

/* The count-up has to start from the printed number, not from zero: the page
   is rendered on the server with the real tally in the HTML, and a client
   that mounted at zero would repaint the figure it had just shown. Layout
   effects run before paint, so the run starts in the same frame the reader
   first sees - on the server, where there is no layout, it degrades to the
   plain effect and simply never runs. */
const useBeforePaint = typeof window === 'undefined' ? useEffect : useLayoutEffect;

const TICK_MS = 640;

/**
 * A tally that counts up to its figure once, in mono.
 *
 * Isolated and memoised deliberately: it is the only thing on the page that
 * re-renders per frame, and it must never drag the ballot's layout through
 * its animation with it.
 */
const TickingTally = memo(function TickingTally({
  value,
  format,
}: {
  value: number;
  format: (n: number) => string;
}) {
  const reduced = useReducedMotion();
  const [shown, setShown] = useState(value);

  useBeforePaint(() => {
    if (reduced || value <= 0) {
      setShown(value);
      return;
    }
    let raf = 0;
    let start = 0;
    const step = (now: number) => {
      if (!start) start = now;
      const t = Math.min(1, (now - start) / TICK_MS);
      /* Hard-out, the same curve the rules and the bars use - the figure
         lands rather than easing to a stop. */
      const eased = 1 - Math.pow(1 - t, 3);
      setShown(Math.round(value * eased));
      if (t < 1) raf = requestAnimationFrame(step);
    };
    setShown(0);
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value, reduced]);

  return <span className={styles.tabular}>{format(shown)}</span>;
});

interface SideBlockProps {
  side: BallotSide;
  index: number;
  selected: boolean;
  onSelect: (id: string) => void;
  copy: LeadCopy;
}

function SideBlock({ side, index, selected, onSelect, copy }: SideBlockProps) {
  return (
    <button
      type="button"
      className={`${styles.side} ${selected ? styles.sideOn : ''}`}
      style={{ '--i': index, '--pct': side.pct / 100 } as CSSProperties}
      onClick={() => onSelect(side.id)}
      aria-pressed={selected}
    >
      <span className={styles.sideHead}>
        <span className={styles.mark} aria-hidden>
          {selected ? '■' : '□'}
        </span>
        <span className={styles.sideLabel}>{side.label}</span>
        {selected ? <span className={styles.you}>{copy.yourVote}</span> : null}
        <span className={`${styles.pct} ${styles.tabular}`}>{side.pct}%</span>
      </span>
      <span className={styles.track}>
        <span className={styles.bar} />
      </span>
      <span className={`${styles.sideCount} ${styles.tabular}`}>
        {copy.countOf(side.votes)}
      </span>
    </button>
  );
}

interface LeadBallotProps {
  ballot: Ballot;
  /** Printed on the rail - formatted on the server so both renders agree. */
  issueDate: string;
  /** How many topics wait below the fold, for the jump link. */
  queueCount: number;
  locale: Locale;
}

/**
 * Variant 3's whole hypothesis, in one component.
 *
 * The canonical homepage opens on an argument and reaches a ballot several
 * screens later. This opens ON the ballot: the hottest open topic in the
 * country, its two sides as control surfaces, above the fold, before any
 * claim about why the platform exists. Everything else on the page is
 * downstream of the reader having already answered something.
 *
 * The selection here is honest about what it is - the tally moves with the
 * reader's +1 so the surface answers back, and the ballot is signed on the
 * vote page, which the CTA carries them into with their answer attached.
 */
export function LeadBallot({ ballot, issueDate, queueCount, locale }: LeadBallotProps) {
  const t = COPY[locale];
  const [selected, setSelected] = useState<string | null>(null);

  const sides = useMemo(
    () => [ballot.forSide, ballot.againstSide].filter((s): s is BallotSide => !!s),
    [ballot.forSide, ballot.againstSide]
  );

  /* The reader's +1, applied to the standing so the bars answer the tap.
     Recomputed against the new total, not just the tapped side, or the two
     percentages stop summing to the ballot. */
  const view = useMemo(() => {
    if (!selected) return sides;
    const bumped = sides.map((s) =>
      s.id === selected ? { ...s, votes: s.votes + 1 } : s
    );
    const total = bumped.reduce((sum, s) => sum + s.votes, 0) || 1;
    return bumped.map((s) => ({ ...s, pct: Math.round((s.votes / total) * 100) }));
  }, [selected, sides]);

  const chosen = selected ? sides.find((s) => s.id === selected) ?? null : null;
  const total = selected ? ballot.total + 1 : ballot.total;
  const numberLocale = locale === 'he' ? 'he-IL' : 'en-US';

  return (
    <section className={styles.lead} aria-labelledby="lead-question">
      <div className={styles.grid}>
        <div className={styles.ballotCol}>
          <p className={styles.kicker}>
            {/* Decorative: the kicker beside it already says "live". */}
            <span className={styles.live} aria-hidden />
            {t.kicker}
            <span className={styles.scopeTag}>
              {ballot.scope === 'national'
                ? t.scopeNational
                : t.scopeLocal(ballot.city)}
            </span>
          </p>

          <p className={styles.deck}>{t.deck}</p>

          {/* The instrument, where the ballot is a bill. */}
          {ballot.kicker ? (
            <p className={styles.instrument}>{ballot.kicker}</p>
          ) : null}

          <h1 id="lead-question" className={styles.question}>
            {ballot.headline}
          </h1>

          {ballot.standfirst ? (
            <p className={styles.standfirst}>{ballot.standfirst}</p>
          ) : null}

          <div className={styles.sides} role="group" aria-label={t.sidesAria}>
            {view.map((side, i) => (
              <SideBlock
                key={side.id}
                side={side}
                index={i}
                selected={selected === side.id}
                onSelect={setSelected}
                copy={t}
              />
            ))}
          </div>

          {/* The live region holds ONLY the confirmation, and only once the
              reader has answered. It used to wrap the tally as well - which
              made a counter that re-renders every frame into an aria-live
              region, and queued one announcement per frame of the count-up
              at any screen reader listening. */}
          {selected ? (
            <p className={styles.note} role="status">
              <span aria-hidden>✓ </span>
              {t.previewNote}
            </p>
          ) : (
            <p className={styles.note}>
              {ballot.total === 0 ? (
                t.noBallotsYet
              ) : (
                <TickingTally value={total} format={t.totalOf} />
              )}
            </p>
          )}

          <div className={styles.actions}>
            <NewsButton
              href={sideHref(ballot, chosen)}
              variant="red"
              size="lg"
              trailing={<span aria-hidden>{t.arrow}</span>}
            >
              {chosen ? t.ctaContinue : t.ctaOpen}
            </NewsButton>
          </div>

          {/* The same three facts the rail used to carry as badges, set as
              what they actually are: the sequence a press starts. A reader
              deciding whether to touch a civic ballot needs the process, not
              three adjectives. */}
          <ol className={styles.steps} aria-label={t.stepsLabel}>
            {t.steps.map(([head, note], i) => (
              <li key={head}>
                <span className={styles.stepNum} aria-hidden>
                  {i + 1}
                </span>
                <span className={styles.stepHead}>{head}</span>
                <span className={styles.stepNote}>{note}</span>
              </li>
            ))}
          </ol>
        </div>

        <aside className={styles.rail} aria-label={t.railIssue}>
          <dl className={styles.railList}>
            <div className={styles.railRow}>
              <dt>{t.railIssue}</dt>
              <dd className={styles.tabular}>{issueDate}</dd>
            </div>
            <div className={styles.railRow}>
              <dt>{t.railArena}</dt>
              <dd>
                <MunicipalityLink name={ballot.city} locale={locale} />
              </dd>
            </div>
            <div className={styles.railRow}>
              <dt>{t.railCloses}</dt>
              <dd className={styles.tabular}>{t.daysOf(ballot.daysLeft)}</dd>
            </div>
            <div className={styles.railRow}>
              <dt>{t.railBallots}</dt>
              <dd className={styles.tabular}>{total.toLocaleString(numberLocale)}</dd>
            </div>
            <div className={styles.railRow}>
              <dt>{t.railHeat}</dt>
              <dd className={styles.tabular}>
                {ballot.heat === null ? t.heatUnmeasured : t.heatOf(ballot.heat)}
              </dd>
            </div>
          </dl>
        </aside>
      </div>

      <a className={styles.fold} href="#queue">
        <span>{queueCount > 0 ? t.foldOf(queueCount) : t.foldNone}</span>
        <span aria-hidden>↓</span>
      </a>
    </section>
  );
}
