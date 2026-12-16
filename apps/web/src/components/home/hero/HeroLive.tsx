'use client';

/**
 * The hero's live half (docs/HOME_VOTE_DESK.md §2 Hero, The hero is live):
 * each scope's leading open ballot (`leadingBallots`) seated in its chamber
 * with its split open, its seats glimmering as the answers land; under each
 * its figures counting on and its caption glimmering with the seats, its
 * shares and, where the source has one, its running trend and the minute's
 * answers on it; along the foot every answer the desk takes. The desk's source and clock (`useDeskSource`, `useDeskDemo`
 * from the page's tick), so the hero and the desk print the same counts;
 * held while the reader pauses what is live (`useHeld`). The record has no
 * trend and no arrivals, so it prints neither.
 */
import { Fragment, Suspense, use, useId, useMemo, type CSSProperties } from 'react';
import { countOf, figureRuns } from '@sync/civic/living-consensus/civic-format';
import {
  DEMO_DESK,
  DEMO_DESK_PACE,
  deskTrendHours,
  deskTrendDriftAt,
  deskTrendOf,
  type DeskArrival,
  type DeskDemoVote,
} from '@sync/civic/living-consensus/demo-desk';
import { tallyOf } from '@sync/civic/living-consensus/tally';
import { OPENING_HERO_COPY } from '@sync/civic/press/OpeningHero.copy';
import { CountUp } from '@/components/press/bento/CountUp';
import { pulseDotClass } from '@/components/press/bento/parts';
import { useDeskDemo } from '@/hooks/useDeskDemo';
import { useHeld } from '@/hooks/useLivePause';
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
/** The arrivals the feed prints: more than the widest measure shows, so the line runs off its end. */
const ARRIVALS_SHOWN = 8;
const NO_ARRIVALS: readonly DeskArrival[] = [];
const NO_TREND = (): null => null;

/** A running trend: its points, the last still filling, and how far that stretch has run. */
interface LiveTrend {
  readonly points: readonly number[];
  readonly drift: number;
}

/** A caption part's place in the glimmer's cascade, read by the glimmering parts inside it. */
const glimmerAt = (place: number): CSSProperties =>
  ({ '--glimmer-phase': glimmerPhase('dots', place) }) as CSSProperties;
const NO_RATE = (): null => null;

export function HeroLive({ locale, configured, recordLeaders, startTick }: HeroLiveProps) {
  const source = useDeskSource(configured);

  if (source === 'demo') return <DemoBoard locale={locale} startTick={startTick} />;
  return (
    <Suspense fallback={<Board locale={locale} leaders={null} />}>
      <RecordBoard locale={locale} recordLeaders={recordLeaders} />
    </Suspense>
  );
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
      trendOf={trendOf}
      rateOf={rateOf}
      arrivals={arrivals}
      feedBallots={ballots}
      demo
    />
  );
}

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

  return <Board locale={locale} leaders={leaders} />;
}

interface BoardProps {
  readonly locale: Locale;
  /** The leaders, Knesset first; null while the record's ballots are being read. */
  readonly leaders: readonly Leading[] | null;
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
 * The chambers beside the reminder, and the feed across the foot. With no
 * open ballot in either scope it prints nothing, and the reminder holds
 * the tile alone.
 */
function Board({
  locale,
  leaders,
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
    <>
      <div className={styles.board} role="group" aria-labelledby={headId}>
        <p className={styles.boardHead}>
          <span id={headId}>{copy.leadingTitle}</span>
          {demo ? <span className={styles.demoMark}>{copy.demoMark}</span> : null}
        </p>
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
      </div>

      {arrivals.length > 0 ? (
        // A picture of the stream, not a reading of it: no screen reader
        // hears an answer land (D7); the chambers carry the split.
        <div className={styles.feed} aria-hidden="true">
          <p className={styles.feedHead}>
            <i className={pulseDotClass} />
            {copy.arrivalsTitle}
          </p>
          <Arrivals
            locale={locale}
            arrivals={arrivals}
            ballots={feedBallots ?? ballots}
            revealed={isLeading}
            layout="line"
          />
        </div>
      ) : null}
    </>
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
 * One leading ballot: the house it stands for over its chamber seated by
 * the public and glimmering, then its title, place, voters and the
 * minute's answers counting on, its shares, and its running trend; the
 * caption's figures and dots glimmer with the seats, each its own place in
 * the cascade (a share's dot and figure one place).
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
      <p className={styles.scopeHead}>{copy.scopeHeads[ballot.scope]}</p>
      <Hemicycle
        seats={ballot.chamber.seats}
        tones={seating.tones}
        rtl={rtl}
        label={copy.chamberAria(chamber, ballot.title, split)}
        glimmer
      />
      <figcaption className={styles.caption} style={GLIMMER_VARS}>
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
        {trend ? (
          <span className={styles.trendRow}>
            <span className={styles.trendTitle}>
              {copy.trendTitle(countOf(deskTrendHours(), locale))}
            </span>
            <Trend
              points={trend.points}
              drift={trend.drift}
              rtl={rtl}
              revealed
              aria={copy.trendAria}
              className={styles.trend}
              live
            />
          </span>
        ) : null}
      </figcaption>
    </figure>
  );
}
