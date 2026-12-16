'use client';

/**
 * The hero's live half (docs/HOME_VOTE_DESK.md §2 Hero): each scope's
 * leading open ballot (`leadingBallots`) seated in its chamber with its
 * split open, moving as the answers land; under each its shares and, where
 * the source has one, its trend; along the foot the votes coming in on the
 * two. The desk's source and clock (`useDeskSource`, `useDeskDemo` from the
 * page's tick), so the hero and the desk print the same counts; held while
 * the reader pauses what is live (`useHeld`). The record has no trend and
 * no arrivals, so it prints neither.
 */
import { Suspense, use, useId, useMemo } from 'react';
import { countOf } from '@sync/civic/living-consensus/civic-format';
import {
  DEMO_DESK,
  DEMO_DESK_PACE,
  deskTrendHours,
  deskTrendOf,
  type DeskArrival,
  type DeskDemoVote,
} from '@sync/civic/living-consensus/demo-desk';
import { tallyOf } from '@sync/civic/living-consensus/tally';
import { OPENING_HERO_COPY } from '@sync/civic/press/OpeningHero.copy';
import { pulseDotClass } from '@/components/press/bento/parts';
import { useDeskDemo } from '@/hooks/useDeskDemo';
import { useHeld } from '@/hooks/useLivePause';
import { useLiveTallies } from '@/hooks/useLiveTallies';
import type { Locale } from '@/lib/i18n';
import { demoDeskBallots, type DeskBallot, type DeskSource } from '@/lib/vote-desk';
import { Arrivals } from '../desk/Arrivals';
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
/** The arrivals the feed looks through: the last minute's answers. */
const ARRIVALS_KEPT = Math.round(60_000 / DEMO_DESK_PACE.tickMs);
/** The arrivals the feed prints: more than the widest measure shows, so the line runs off its end. */
const ARRIVALS_SHOWN = 8;
const NO_ARRIVALS: readonly DeskArrival[] = [];
const NO_TREND = (): null => null;

export function HeroLive({ locale, configured, recordLeaders, startTick }: HeroLiveProps) {
  const source = useDeskSource(configured);

  if (source === 'demo') return <DemoBoard locale={locale} startTick={startTick} />;
  return (
    <Suspense fallback={<Board locale={locale} leaders={null} />}>
      <RecordBoard locale={locale} recordLeaders={recordLeaders} />
    </Suspense>
  );
}

/** The demo: every invented ballot on the one clock, the leaders and their arrivals from it. */
function DemoBoard({ locale, startTick }: { readonly locale: Locale; readonly startTick: number }) {
  const demo = useHeld(useDeskDemo(startTick, true, ARRIVALS_KEPT), 'demo');
  const ballots = useMemo(() => demoDeskBallots(demo.tick), [demo.tick]);
  const leaders = useMemo(
    () => leadingBallots(ballots, (ballot) => tallyOf(ballot.options)),
    [ballots]
  );
  const arrivals = useMemo(() => {
    const leading = new Set(leaders.map(({ ballot }) => ballot.id));
    return demo.arrivals.filter((arrival) => leading.has(arrival.voteId)).slice(0, ARRIVALS_SHOWN);
  }, [demo.arrivals, leaders]);
  const trendOf = (ballot: DeskBallot): readonly number[] | null => {
    const invented = DEMO_BY_ID.get(ballot.id);
    return invented ? deskTrendOf(invented, demo.tick) : null;
  };

  return <Board locale={locale} leaders={leaders} trendOf={trendOf} arrivals={arrivals} demo />;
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
  readonly trendOf?: (ballot: DeskBallot) => readonly number[] | null;
  /** Newest first, on the leaders only. */
  readonly arrivals?: readonly DeskArrival[];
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
  arrivals = NO_ARRIVALS,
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
              <Chamber
                key={lead.ballot.scope}
                lead={lead}
                trend={trendOf(lead.ballot)}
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
            ballots={ballots}
            revealed={isLeading}
            layout="line"
          />
        </div>
      ) : null}
    </>
  );
}

/**
 * One leading ballot: the house it stands for over its chamber seated by
 * the public, then its title, place, shares and trend.
 */
function Chamber({
  lead,
  trend,
  locale,
  rtl,
}: {
  readonly lead: Leading;
  readonly trend: readonly number[] | null;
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
      />
      <figcaption className={styles.caption}>
        <span className={styles.chamberTitle}>{chamber}</span>
        <span className={styles.ballotTitle}>{ballot.title}</span>
        <span className={styles.meta}>
          {ballot.scope === 'municipal' ? (
            <span className={styles.place}>{ballot.place}</span>
          ) : null}
          <span>{copy.voters(countOf(tally.total, locale))}</span>
        </span>
        <ul className={styles.shares}>
          {ordered.map((segment) => (
            <li
              key={segment.id}
              className={`${styles.share} ${palette.tone}`}
              data-tone={toneOf(segment.position)}
            >
              <span className={styles.shareDot} aria-hidden="true" />
              {segment.label}
              <span className={styles.shareFigure}>{segment.percent}%</span>
            </li>
          ))}
        </ul>
        {trend ? (
          <span className={styles.trendRow}>
            <span className={styles.trendTitle}>
              {copy.trendTitle(countOf(deskTrendHours(), locale))}
            </span>
            <Trend
              points={trend}
              rtl={rtl}
              revealed
              aria={copy.trendAria}
              className={styles.trend}
            />
          </span>
        ) : null}
      </figcaption>
    </figure>
  );
}
