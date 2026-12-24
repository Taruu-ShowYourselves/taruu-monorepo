'use client';

/**
 * The hero's live half (docs/HOME_CANVAS_BUILD.md §4.1, docs/HOME_VOTE_DESK.md
 * §2 Hero): the night board. Its head names it beside the day's live figure
 * (the answers today in the demo, the ballots open now in the record, the
 * figure the bar used to carry); under it each scope's leading open ballot
 * (`leadingBallots`) in a row of its own, its words beside its chamber seated
 * by the public and glimmering as the answers land, its running trend under
 * the seats where the source has one; along the board's foot the newest
 * answer the desk takes, beside the stage's pause on everything live. The
 * desk's source and clock (`useDeskSource`, `useDeskDemo` from the page's
 * tick), so the hero and the desk print the same counts; held while the
 * reader pauses what is live (`useHeld`). The record has no trend and no
 * arrivals, so it prints neither.
 */
import { Fragment, Suspense, use, useId, useMemo, type CSSProperties } from 'react';
import { countOf, figureRuns } from '@sync/civic/living-consensus/civic-format';
import {
  DEMO_DESK,
  DEMO_DESK_PACE,
  deskLandedToday,
  deskTrendHours,
  deskTrendDriftAt,
  deskTrendOf,
  type DeskArrival,
  type DeskDemoVote,
} from '@sync/civic/living-consensus/demo-desk';
import { tallyOf } from '@sync/civic/living-consensus/tally';
import { BENTO_COPY } from '@sync/civic/press/Bento.copy';
import { OPENING_HERO_COPY } from '@sync/civic/press/OpeningHero.copy';
import { CountUp } from '@/components/press/bento/CountUp';
import { pulseDotClass } from '@/components/press/bento/parts';
import { useLedger } from '@/components/press/home/LiveLedger';
import { useDeskDemo } from '@/hooks/useDeskDemo';
import { useHeld, useLivePause } from '@/hooks/useLivePause';
import { useLiveTallies } from '@/hooks/useLiveTallies';
import type { Locale } from '@/lib/i18n';
import { demoDeskBallots, type DeskBallot, type DeskSource } from '@/lib/vote-desk';
import { Arrivals } from '../desk/Arrivals';
import { GLIMMER_VARS, glimmerPhase } from '../desk/glimmer';
import glimmerStyles from '../desk/Glimmer.module.css';
import { Hemicycle } from '../desk/Hemicycle';
import { leadingBallots, type Leading } from '../desk/leading';
import { inPrintOrder, toneOf } from '../desk/tones';
import { Trend } from '../desk/Trend';
import { useDeskSource } from '../desk/useDeskSource';
import palette from '../desk/Tones.module.css';
import styles from './OpeningHero.module.css';

interface HeroLiveProps {
  readonly locale: Locale;
  /** The deployment's source; `?demo=1` / `?demo=0` overrides it on the client. */
  readonly configured: DeskSource;
  /** The record's leading ballot in each scope, as a read still in flight. */
  readonly recordLeaders: Promise<readonly DeskBallot[]>;
  /** The demo clock's tick when the page was printed (`deskEdition`). */
  readonly startTick: number;
}

const DEMO_BY_ID: ReadonlyMap<string, DeskDemoVote> = new Map(
  DEMO_DESK.map((vote) => [vote.id, vote])
);
/** The arrivals kept: the last minute's answers, which a chamber's rate counts. */
const ARRIVALS_KEPT = Math.round(60_000 / DEMO_DESK_PACE.tickMs);
/** The arrivals the ticker keeps to hand: the newest prints, the rest tell a leader's answer apart. */
const ARRIVALS_SHOWN = 8;
const NO_ARRIVALS: readonly DeskArrival[] = [];
const NO_TREND = (): null => null;

/** A running trend: its points, the last still filling, and how far that stretch has run. */
interface LiveTrend {
  readonly points: readonly number[];
  readonly drift: number;
}

/** The day's live figure: the answers landed today (the demo's clock), or the ballots open now (the record's ledger). */
type DayFigure =
  | { readonly kind: 'today'; readonly count: number }
  | { readonly kind: 'open'; readonly count: number };

/** A caption part's place in the glimmer's cascade, read by the glimmering parts inside it. */
const glimmerAt = (place: number): CSSProperties =>
  ({ '--glimmer-phase': glimmerPhase('dots', place) }) as CSSProperties;
const NO_RATE = (): null => null;

export function HeroLive({ locale, configured, recordLeaders, startTick }: HeroLiveProps) {
  const source = useDeskSource(configured);

  if (source === 'demo') return <DemoBoard locale={locale} startTick={startTick} />;
  return (
    <Suspense fallback={<RecordWaiting locale={locale} />}>
      <RecordBoard locale={locale} recordLeaders={recordLeaders} />
    </Suspense>
  );
}

/** The board while the record's ballots are being read: its head, and the wait. */
function RecordWaiting({ locale }: { readonly locale: Locale }) {
  return <Board locale={locale} leaders={null} day={useRecordDay()} />;
}

/**
 * The demo: every invented ballot on the one clock, the leaders from it;
 * the feed every answer the desk takes, and each leader's rate the answers
 * on it in the minute kept.
 */
function DemoBoard({ locale, startTick }: { readonly locale: Locale; readonly startTick: number }) {
  const demo = useHeld(useDeskDemo(startTick, true, ARRIVALS_KEPT), 'demo');
  const ballots = useMemo(() => demoDeskBallots(demo.tick), [demo.tick]);
  const leaders = useMemo(
    () => leadingBallots(ballots, (ballot) => tallyOf(ballot.options)),
    [ballots]
  );
  const arrivals = useMemo(() => demo.arrivals.slice(0, ARRIVALS_SHOWN), [demo.arrivals]);
  const trendOf = (ballot: DeskBallot): LiveTrend | null => {
    const invented = DEMO_BY_ID.get(ballot.id);
    return invented
      ? { points: deskTrendOf(invented, demo.tick), drift: deskTrendDriftAt(demo.tick) }
      : null;
  };
  const rateOf = (ballot: DeskBallot): number =>
    demo.arrivals.filter((arrival) => arrival.voteId === ballot.id).length;

  return (
    <Board
      locale={locale}
      leaders={leaders}
      day={{ kind: 'today', count: deskLandedToday(demo.tick) }}
      trendOf={trendOf}
      rateOf={rateOf}
      arrivals={arrivals}
      feedBallots={ballots}
      demo
    />
  );
}

/** The record's day: what is open now, as the chrome's ledger reads it; none until it has. */
const useRecordDay = (): DayFigure | null => {
  const ledger = useLedger();
  return ledger ? { kind: 'open', count: ledger.readout.votesOpen } : null;
};

/** The record: its leaders as read, their counts from the live stream. */
function RecordBoard({
  locale,
  recordLeaders,
}: {
  readonly locale: Locale;
  readonly recordLeaders: Promise<readonly DeskBallot[]>;
}) {
  const ballots = use(recordLeaders);
  const ids = useMemo(() => ballots.map((ballot) => ballot.id), [ballots]);
  const live = useLiveTallies(ids, { surface: 'hero' });
  const leaders = useMemo(
    () => leadingBallots(ballots, (ballot) => tallyOf(ballot.options, live.counts)),
    [ballots, live.counts]
  );

  return <Board locale={locale} leaders={leaders} day={useRecordDay()} />;
}

interface BoardProps {
  readonly locale: Locale;
  /** The leaders, Knesset first; null while the record's ballots are being read. */
  readonly leaders: readonly Leading[] | null;
  /** The day's live figure on the head; null until there is a reading. */
  readonly day: DayFigure | null;
  readonly trendOf?: (ballot: DeskBallot) => LiveTrend | null;
  /** The answers on a leader in the last minute; null where the source keeps none. */
  readonly rateOf?: (ballot: DeskBallot) => number | null;
  /** Newest first, on any ballot: a leader's prints its answer, any other's is veiled. */
  readonly arrivals?: readonly DeskArrival[];
  /** The ballots the arrivals land in, for their titles; the leaders' when not given. */
  readonly feedBallots?: readonly DeskBallot[];
  readonly demo?: boolean;
}

/**
 * The night board beside the opening's words: its head with the day's
 * figure, the chambers one row each, and the ticker along its foot. With no
 * open ballot in either scope it prints nothing, and the words hold the
 * panel alone.
 */
function Board({
  locale,
  leaders,
  day,
  trendOf = NO_TREND,
  rateOf = NO_RATE,
  arrivals = NO_ARRIVALS,
  feedBallots,
  demo = false,
}: BoardProps) {
  const copy = OPENING_HERO_COPY[locale];
  const rtl = locale === 'he';
  const headId = useId();
  const ballots = useMemo(() => (leaders ?? []).map(({ ballot }) => ballot), [leaders]);
  if (leaders !== null && leaders.length === 0) return null;
  const isLeading = (voteId: string) => ballots.some((ballot) => ballot.id === voteId);

  return (
    // A night region (docs/DESIGN_TOKENS.md §11.2) on the hero's stone: its
    // Uxy roles resolve to the night set, and the desk's palette reads the
    // ink ground's own tones for abstain, the veil and the rules.
    <div
      className={`${styles.board} ${palette.ink}`}
      role="group"
      aria-labelledby={headId}
      data-theme="dark"
    >
      <div className={styles.boardHead}>
        <span id={headId} className={styles.boardTitle}>
          {copy.leadingTitle}
        </span>
        {day !== null ? <DayPulse locale={locale} day={day} demo={demo} /> : null}
      </div>
      {leaders === null ? (
        <p className={styles.waiting}>{copy.waiting}</p>
      ) : (
        <div className={styles.chambers}>
          {leaders.map((lead) => (
            // By ballot: a new leader is a new reading, its figures counted afresh.
            <Chamber
              key={lead.ballot.id}
              lead={lead}
              trend={trendOf(lead.ballot)}
              rate={rateOf(lead.ballot)}
              locale={locale}
              rtl={rtl}
            />
          ))}
        </div>
      )}

      {arrivals.length > 0 ? (
        // The ticker: a day region on the night board, the newest answer
        // beside the stage's pause on everything live.
        <div className={styles.ticker} data-theme="light">
          <p className={styles.tickerHead}>
            <i className={pulseDotClass} />
            {copy.arrivalsTitle}
          </p>
          <Arrivals
            locale={locale}
            arrivals={arrivals}
            ballots={feedBallots ?? ballots}
            revealed={isLeading}
            layout="ticker"
          />
          <LivePause locale={locale} />
        </div>
      ) : null}
    </div>
  );
}

/**
 * The day's live figure (the figure the bar used to carry): its pulse, the
 * count, and in the demo its stamp. The count moves with the clock, so it is
 * a picture for the eye; the head's words carry the board's name.
 */
function DayPulse({
  locale,
  day,
  demo,
}: {
  readonly locale: Locale;
  readonly day: DayFigure;
  readonly demo: boolean;
}) {
  const copy = OPENING_HERO_COPY[locale];
  const count = countOf(day.count, locale);
  return (
    <span className={styles.dayPulse}>
      <i className={pulseDotClass} />
      <span className={styles.dayFigure}>
        {day.kind === 'today' ? copy.dayPulse(count) : copy.openNow(count)}
      </span>
      {demo ? <span className={styles.demoMark}>{copy.demoMark}</span> : null}
    </span>
  );
}

/**
 * The stage's pause on everything live (WCAG 2.2.2, `useLivePause`): the
 * seats, the figures, the ticker and the desk hold while it is pressed, and
 * the stage stills its running parts. The same switch as the bar's on every
 * other page: one name that begins with its face, and `aria-pressed`.
 */
function LivePause({ locale }: { readonly locale: Locale }) {
  const { paused, setPaused } = useLivePause();
  return (
    <button
      type="button"
      className={styles.livePause}
      aria-pressed={paused}
      aria-label={BENTO_COPY[locale].liveToggle}
      data-live-own=""
      onClick={() => setPaused(!paused)}
    >
      {OPENING_HERO_COPY[locale].livePause}
    </button>
  );
}

/**
 * A line of copy whose figure counts on (`CountUp`) and glints, a quiet
 * figure brightening rather than dimming: the first figure run
 * (`figureRuns`) is the value; the words around it stay put and steady.
 */
function Counted({
  text,
  value,
  locale,
}: {
  readonly text: string;
  readonly value: number;
  readonly locale: Locale;
}) {
  const runs = figureRuns(text);
  const at = runs.findIndex((run) => run.figure);
  return (
    <>
      {runs.map((run, index) =>
        index === at ? (
          <CountUp
            key={index}
            className={glimmerStyles.glint}
            value={value}
            locale={locale}
            withheld={run.text}
          />
        ) : (
          <Fragment key={index}>{run.text}</Fragment>
        )
      )}
    </>
  );
}

/**
 * One leading ballot, a row of the board: its words - the house it stands
 * for, the public's chamber, its title, place, voters and the minute's
 * answers counting on, its shares - beside its chamber seated by the public
 * and glimmering, and under the seats its running trend. The figures and
 * dots glimmer with the seats, each its own place in the cascade (a share's
 * dot and figure one place).
 */
function Chamber({
  lead,
  trend,
  rate,
  locale,
  rtl,
}: {
  readonly lead: Leading;
  readonly trend: LiveTrend | null;
  readonly rate: number | null;
  readonly locale: Locale;
  readonly rtl: boolean;
}) {
  const copy = OPENING_HERO_COPY[locale];
  const { ballot, tally, seating } = lead;
  const ordered = inPrintOrder(tally.segments);
  const chamber = copy.publicChamber[ballot.chamber.kind];
  const split = ordered.map((segment) => `${segment.label} ${segment.percent}%`).join(', ');

  return (
    <figure className={styles.chamber}>
      <figcaption className={styles.caption} style={GLIMMER_VARS}>
        <span className={styles.scopeHead}>{copy.scopeHeads[ballot.scope]}</span>
        <span className={styles.chamberTitle}>{chamber}</span>
        <span className={styles.ballotTitle}>{ballot.title}</span>
        <span className={styles.meta}>
          {ballot.scope === 'municipal' ? (
            <span className={styles.place}>{ballot.place}</span>
          ) : null}
          <span style={glimmerAt(0)}>
            <Counted
              text={copy.voters(countOf(tally.total, locale))}
              value={tally.total}
              locale={locale}
            />
          </span>
          {rate !== null ? (
            <span style={glimmerAt(1)}>
              <Counted
                text={copy.arrivalsSummary(countOf(rate, locale))}
                value={rate}
                locale={locale}
              />
            </span>
          ) : null}
        </span>
        <ul className={styles.shares}>
          {ordered.map((segment, place) => (
            <li
              key={segment.id}
              className={`${styles.share} ${palette.tone}`}
              data-tone={toneOf(segment.position)}
              style={glimmerAt(2 + place)}
            >
              <span className={`${styles.shareDot} ${glimmerStyles.glimmer}`} aria-hidden="true" />
              {segment.label}
              <CountUp
                className={`${styles.shareFigure} ${glimmerStyles.glimmer}`}
                value={segment.percent}
                locale={locale}
                withheld=""
                suffix="%"
              />
            </li>
          ))}
        </ul>
      </figcaption>
      <div className={styles.seats}>
        <Hemicycle
          seats={ballot.chamber.seats}
          tones={seating.tones}
          rtl={rtl}
          label={copy.chamberAria(chamber, ballot.title, split)}
          glimmer
        />
        {trend ? (
          <span className={styles.trendRow}>
            <Trend
              points={trend.points}
              drift={trend.drift}
              rtl={rtl}
              revealed
              aria={copy.trendAria}
              className={styles.trend}
              live
            />
            <span className={styles.trendTitle}>
              {copy.trendTitle(countOf(deskTrendHours(), locale))}
            </span>
          </span>
        ) : null}
      </div>
    </figure>
  );
}
