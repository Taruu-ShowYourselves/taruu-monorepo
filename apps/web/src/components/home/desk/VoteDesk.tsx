'use client';

/**
 * The vote desk (docs/HOME_VOTE_DESK.md): a spotlight of the open ballots -
 * one in the middle, answered with one tap, its neighbours sliding to it -
 * standing on its background: the public seated in the chamber, the
 * populations behind the answers, the trend and the answers coming in.
 *
 * One port, two adapters (§5). The demo's ballots, counts and arrivals come
 * from the invented clock and its answers stay on the device; the record's
 * ballots come from the read, its counts from the live stream, and its
 * answers go through the site's one casting path (`useDeskCast`).
 */
import {
  Suspense,
  use,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react';
import Link from 'next/link';
import { breakdownOf, type BreakdownTable } from '@sync/civic/living-consensus/breakdown';
import { apportion, seatOwners } from '@sync/civic/living-consensus/chamber';
import { countOf, formatTimeLeft } from '@sync/civic/living-consensus/civic-format';
import { demoReadingAt } from '@sync/civic/living-consensus/demo-booth';
import {
  DEMO_DESK,
  DEMO_DESK_PACE,
  deskLandedToday,
  deskPlacesOf,
  deskTrendHours,
  deskTrendOf,
  type DeskDemoVote,
} from '@sync/civic/living-consensus/demo-desk';
import { tallyOf, type Tally, type TallyOption } from '@sync/civic/living-consensus/tally';
import { VOTE_DESK_COPY, type DeskScope } from '@sync/civic/press/VoteDesk.copy';
import { BarSlotFill } from '@/components/press/bento/BarSlot';
import { useLedger } from '@/components/press/home/LiveLedger';
import { useDeskAnswers } from '@/hooks/useDeskAnswers';
import { useDeskCast, type CastState } from '@/hooks/useDeskCast';
import { useDeskDemo } from '@/hooks/useDeskDemo';
import { useLiveTallies } from '@/hooks/useLiveTallies';
import { localePrefix, type Locale } from '@/lib/i18n';
import { requestLocality } from '@/lib/locality';
import {
  DESK_QUERY_FLAG,
  deskSourceOf,
  demoDeskBallots,
  type DeskBallot,
  type DeskSource,
} from '@/lib/vote-desk';
import { DeskGround } from './DeskGround';
import { FocusStage } from './FocusStage';
import { inPrintOrder, printOrderOf, toneOf } from './tones';
import { useSpotlight } from './useSpotlight';
import palette from './Tones.module.css';
import styles from './VoteDesk.module.css';

interface VoteDeskProps {
  readonly locale: Locale;
  /** The deployment's source; `?demo=1` / `?demo=0` overrides it on the client. */
  readonly configured: DeskSource;
  /**
   * The record's open ballots, as a read still in flight: the demo never
   * waits on it, and the record suspends on it, so a slow record never
   * holds the desk.
   */
  readonly recordBallots: Promise<readonly DeskBallot[]>;
  /** The demo clock's tick when the page was printed. */
  readonly startTick: number;
  /** The instant the page was printed. */
  readonly printedAt: number;
}

const DEMO_BY_ID: ReadonlyMap<string, DeskDemoVote> = new Map(
  DEMO_DESK.map((vote) => [vote.id, vote])
);
const SCOPES: readonly DeskScope[] = ['knesset', 'municipal'];
const NO_IDS: readonly string[] = [];
const NO_COUNTS: ReadonlyMap<string, number> = new Map();

/** Arrivals the feed prints at once. */
const ARRIVALS_SHOWN = 4;
/** Ticks between the screen reader's summaries of the count: one a minute. */
const SUMMARY_TICKS = Math.round(60_000 / DEMO_DESK_PACE.tickMs);
/**
 * The desk's source (docs/HOME_VOTE_DESK.md §5): the deployment's, unless
 * the query flag asks for the other. The demo prints at once; the record
 * waits for its read under a Suspense boundary.
 */
export function VoteDesk({ configured, recordBallots, ...rest }: VoteDeskProps) {
  const [source, setSource] = useState<DeskSource>(configured);

  useEffect(() => {
    const flag = new URLSearchParams(window.location.search).get(DESK_QUERY_FLAG) ?? undefined;
    setSource(deskSourceOf(flag, configured, false));
  }, [configured]);

  if (source === 'demo') return <DeskBody {...rest} source="demo" recordBallots={NO_BALLOTS} />;
  return (
    <Suspense fallback={<DeskWaiting locale={rest.locale} />}>
      <RecordDesk {...rest} recordBallots={recordBallots} />
    </Suspense>
  );
}

const NO_BALLOTS: readonly DeskBallot[] = [];

function RecordDesk({ recordBallots, ...rest }: Omit<VoteDeskProps, 'configured'>) {
  return <DeskBody {...rest} source="record" recordBallots={use(recordBallots)} />;
}

/** While the record's read is in flight: the desk's frame, saying so. */
function DeskWaiting({ locale }: { readonly locale: Locale }) {
  return (
    <section className={styles.desk} aria-busy="true">
      <article className={styles.ballot}>
        <p className={styles.brief}>{VOTE_DESK_COPY[locale].waiting}</p>
      </article>
    </section>
  );
}

interface DeskBodyProps extends Omit<VoteDeskProps, 'configured' | 'recordBallots'> {
  readonly source: DeskSource;
  readonly recordBallots: readonly DeskBallot[];
}

function DeskBody({ locale, source, recordBallots, startTick, printedAt }: DeskBodyProps) {
  const copy = VOTE_DESK_COPY[locale];
  const rtl = locale === 'he';
  const [scope, setScope] = useState<DeskScope>('knesset');
  const [now, setNow] = useState(printedAt);
  const question = useRef<HTMLHeadingElement>(null);
  /** Set by a press, a key or "next": the ballot that comes to the middle takes the focus. */
  const focusArriving = useRef(false);
  const ledger = useLedger();

  useEffect(() => {
    setNow(Date.now());
    const timer = window.setInterval(() => {
      setNow(Date.now());
    }, 60_000);
    return () => {
      window.clearInterval(timer);
    };
  }, []);

  const demo = useDeskDemo(startTick, source === 'demo');
  const device = useDeskAnswers();
  const recordIds = useMemo(() => recordBallots.map((ballot) => ballot.id), [recordBallots]);
  const live = useLiveTallies(source === 'record' ? recordIds : NO_IDS);
  const record = useDeskCast(locale, source === 'record', recordIds);

  const ballots = useMemo(
    () => (source === 'demo' ? demoDeskBallots(demo.tick) : recordBallots),
    [demo.tick, recordBallots, source]
  );
  const shownScope = ballots.some((ballot) => ballot.scope === scope)
    ? scope
    : (SCOPES.find((item) => ballots.some((ballot) => ballot.scope === item)) ?? scope);
  const inScope = useMemo(
    () => ballots.filter((ballot) => ballot.scope === shownScope),
    [ballots, shownScope]
  );
  const spot = useSpotlight(Math.max(1, inScope.length), rtl, shownScope, () => {
    focusArriving.current = true;
  });
  const current = Math.min(spot.current, Math.max(0, inScope.length - 1));
  const ballot = inScope[current];
  const choices = source === 'demo' ? device.answers : record.choices;

  /** A ballot's options as they stand: the source's count, and on the demo the visitor's own answer. */
  const optionsOf = useCallback(
    (item: DeskBallot): TallyOption[] =>
      source === 'demo'
        ? item.options.map((option) => ({
            ...option,
            votes: option.votes + (device.answers[item.id] === option.id ? 1 : 0),
          }))
        : [...item.options],
    [device.answers, source]
  );
  const tallyFor = useCallback(
    (item: DeskBallot): Tally =>
      tallyOf(optionsOf(item), source === 'record' ? live.counts : NO_COUNTS),
    [live.counts, optionsOf, source]
  );

  const choose = (voteId: string, optionId: string) => {
    if (source === 'demo') device.answer(voteId, optionId);
    else record.cast(voteId, optionId);
  };

  const goTo = (index: number) => {
    focusArriving.current = true;
    spot.goTo(index);
  };
  const move = (step: 1 | -1) => {
    if (inScope.length < 2) return;
    focusArriving.current = true;
    spot.move(step);
  };

  // The ballot a press, a key or "next" brings to the middle takes the focus
  // at its question; a drag or a fling moves no focus.
  useEffect(() => {
    if (!focusArriving.current) return;
    focusArriving.current = false;
    question.current?.focus({ preventScroll: true });
  }, [current]);
  const nextUnanswered = () => {
    const ahead = inScope.findIndex(
      (item, index) => index > current && choices[item.id] === undefined
    );
    const first = inScope.findIndex((item) => choices[item.id] === undefined);
    const target = ahead >= 0 ? ahead : first;
    if (target >= 0 && target !== current) goTo(target);
    else move(1);
  };

  /** Arrow keys move the spotlight the way the page reads. */
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    const forward = (event.key === 'ArrowLeft') === rtl;
    move(forward ? 1 : -1);
    event.preventDefault();
  };

  const options = ballot ? optionsOf(ballot) : [];
  const tally = ballot ? tallyFor(ballot) : tallyOf([], NO_COUNTS);
  const mine = ballot ? choices[ballot.id] : undefined;
  const revealed = mine !== undefined;
  const chosen = tally.segments.find((segment) => segment.id === mine);
  const castState: CastState | null =
    ballot && source === 'record' ? (record.states[ballot.id] ?? null) : null;
  const invented = ballot && source === 'demo' ? DEMO_BY_ID.get(ballot.id) : undefined;
  const cuts: readonly BreakdownTable[] | null = invented
    ? breakdownOf(demoReadingAt(invented, tally), options)
    : null;
  const trend = invented ? deskTrendOf(invented, demo.tick) : null;
  const places = invented
    ? deskPlacesOf(
        invented,
        options.map((option) => option.votes)
      )
    : [];
  const order = printOrderOf(tally.segments.length);
  const publicSeats = ballot ? apportion(tally, ballot.chamber) : [];
  const publicTones = revealed ? seatOwners(publicSeats, order).map(toneOf) : [];
  const chamberVote = ballot?.chamberVote ?? null;
  const chamberTones =
    chamberVote && ballot
      ? [
          ...seatOwners(chamberVote, order).map(toneOf),
          ...Array.from(
            {
              length: Math.max(
                0,
                ballot.chamber.seats - chamberVote.reduce((sum, seats) => sum + seats, 0)
              ),
            },
            () => 'absent' as const
          ),
        ]
      : null;
  const left = ballot ? formatTimeLeft(ballot.endDate, now, locale) : null;
  const today = source === 'demo' ? deskLandedToday(demo.tick) : null;
  const summaryTick = demo.tick - (demo.tick % SUMMARY_TICKS);
  const signIn = `${localePrefix(locale)}/sign-in?redirect=${encodeURIComponent(`${localePrefix(locale)}/`)}`;
  /** The other scope with open ballots: where the empty desk sends the visitor. */
  const elsewhere = SCOPES.find(
    (item) => item !== shownScope && ballots.some((ballot) => ballot.scope === item)
  );
  /**
   * One card in the spotlight: the ballot in the middle, a teaser beside it
   * (display only: a press reaches it through the row, a key through the
   * arrows). `useSpotlight` places and shades it.
   */
  /**
   * A card carries both its faces (docs/HOME_VOTE_DESK.md "The cards move as
   * one scene"): the ballot and the preview, each laid out once at its own
   * width; the row's position decides how much of each shows. Only the card
   * the row rests on is live: its ballot takes the keys, the question's
   * heading and the spoken answer; every other face is display.
   */
  const ballotFace = (item: DeskBallot, index: number, live: boolean) => {
    const itemTally = tallyFor(item);
    const itemMine = choices[item.id];
    const itemChosen = itemTally.segments.find((segment) => segment.id === itemMine);
    const itemCast: CastState | null =
      source === 'record' ? (record.states[item.id] ?? null) : null;
    const itemLeft = formatTimeLeft(item.endDate, now, locale);
    return (
      <article
        className={styles.ballot}
        data-revealed={itemMine !== undefined}
        inert={!live}
        aria-hidden={live ? undefined : true}
      >
        <p className={styles.where}>
          <span className={styles.place}>{item.place}</span>
          {item.stage ? <span>{copy.stages[item.stage]}</span> : null}
          {itemLeft ? <span>{copy.closes(itemLeft)}</span> : null}
          <span className={styles.whereAt}>{copy.position(index + 1, inScope.length)}</span>
        </p>
        {live ? (
          <h1 id="desk-question" ref={question} tabIndex={-1} className={styles.question}>
            {item.title}
          </h1>
        ) : (
          <p className={styles.question}>{item.title}</p>
        )}
        {item.brief ? <p className={styles.brief}>{item.brief}</p> : null}

        <div className={styles.console} role="group" aria-label={copy.answersLabel}>
          {itemTally.segments.map((segment) => (
            <button
              key={segment.id}
              type="button"
              className={`${styles.key} ${palette.tone}`}
              data-tone={toneOf(segment.position)}
              aria-pressed={itemMine === segment.id}
              disabled={itemCast === 'casting' || itemCast === 'recorded'}
              onClick={() => {
                choose(item.id, segment.id);
              }}
            >
              <span className={styles.lamp} aria-hidden="true" />
              <span>{segment.label}</span>
              {itemMine !== undefined ? (
                <span className={styles.keyShare}>{segment.percent}%</span>
              ) : null}
            </button>
          ))}
        </div>

        <div className={styles.after}>
          <div className={styles.afterText} aria-live={live ? 'polite' : undefined}>
            {itemChosen ? (
              <AfterAnswer
                source={source}
                state={itemCast}
                label={itemChosen.label}
                percent={itemChosen.percent}
                message={record.messages[item.id]}
                signedIn={record.signedIn}
                signIn={signIn}
                locale={locale}
              />
            ) : null}
          </div>
          {live && itemChosen && inScope.length > 1 ? (
            <button type="button" className={styles.next} onClick={nextUnanswered}>
              {copy.next}
              <span aria-hidden="true">{rtl ? '←' : '→'}</span>
            </button>
          ) : null}
        </div>
      </article>
    );
  };

  const card = (item: DeskBallot, index: number) => {
    const live = index === current;
    return (
      <div
        key={item.id}
        className={styles.spot}
        data-spot={index}
        data-current={live ? 'true' : undefined}
        aria-hidden={live ? undefined : 'true'}
      >
        {ballotFace(item, index, live)}
        <Teaser
          ballot={item}
          tally={tallyFor(item)}
          answered={choices[item.id] !== undefined}
          locale={locale}
        />
      </div>
    );
  };

  return (
    <section className={styles.desk} aria-labelledby="desk-question">
      <div className={styles.top}>
        <div className={styles.scopes} role="group" aria-label={copy.scopesLabel}>
          {SCOPES.map((item) => (
            <button
              key={item}
              type="button"
              aria-pressed={shownScope === item}
              className={styles.scope}
              onClick={() => {
                setScope(item);
                if (item === 'municipal' && shownScope !== item) requestLocality();
              }}
            >
              {copy.scopes[item]}
            </button>
          ))}
        </div>
        <BarSlotFill>
          <p className={styles.pulse}>
            <span className={styles.pulseDot} aria-hidden="true" />
            {today !== null ? (
              <span aria-hidden="true">{copy.pulse(countOf(today, locale))}</span>
            ) : ledger ? (
              <span>{copy.openNow(countOf(ledger.readout.votesOpen, locale))}</span>
            ) : null}
            {source === 'demo' ? <span className={styles.demoMark}>{copy.demoMark}</span> : null}
          </p>
        </BarSlotFill>
        {source === 'demo' ? (
          <p className="sr-only" aria-live="polite">
            {copy.pulse(countOf(deskLandedToday(summaryTick), locale))}
          </p>
        ) : null}
      </div>

      <div
        ref={spot.row}
        className={styles.spotlight}
        data-ready={spot.ready || undefined}
        role="group"
        aria-label={copy.spotlightLabel}
        onKeyDown={onKeyDown}
        {...spot.handlers}
      >
        {/* Reserves the row's height: the tallest a ballot can stand at the ballot's width. */}
        <div className={styles.sizer} aria-hidden="true" inert>
          <div className={styles.ballot}>
            <p className={styles.where}>&nbsp;</p>
            <p className={styles.question}>&nbsp;</p>
            <p className={styles.brief}>&nbsp;</p>
            <div className={styles.console}>
              {[0, 1, 2].map((key) => (
                <span key={key} className={styles.key}>
                  &nbsp;
                </span>
              ))}
            </div>
            <div className={styles.after} />
          </div>
        </div>
        {inScope.length > 0 ? (
          inScope.map(card)
        ) : (
          <div className={styles.spot} data-spot={0} data-current="true">
            <article className={styles.ballot}>
              <h1 id="desk-question" className={styles.question}>
                {copy.empty(copy.scopes[shownScope])}
              </h1>
              <p className={styles.brief}>{copy.emptyHelp}</p>
              <div className={styles.after}>
                {elsewhere ? (
                  <button
                    type="button"
                    className={styles.next}
                    onClick={() => {
                      setScope(elsewhere);
                      if (elsewhere === 'municipal') requestLocality();
                    }}
                  >
                    {copy.emptySwitch(copy.scopes[elsewhere])}
                  </button>
                ) : (
                  <Link className={styles.next} href={`${localePrefix(locale)}/votes`}>
                    {copy.emptyArchive}
                  </Link>
                )}
              </div>
            </article>
          </div>
        )}
      </div>

      {ballot ? (
        <>
          <DeskGround
            locale={locale}
            rtl={rtl}
            ballot={ballot}
            tally={tally}
            revealed={revealed}
            publicSeats={publicSeats}
            publicTones={publicTones}
            chamberTones={chamberTones}
            cuts={cuts}
            trend={trend}
            places={places}
            options={options}
            trendHours={deskTrendHours()}
            arrivals={
              source === 'demo'
                ? demo.arrivals
                    .filter((arrival) => inScope.some((item) => item.id === arrival.voteId))
                    .slice(0, ARRIVALS_SHOWN)
                : []
            }
            ballots={inScope}
            answers={choices}
          />
          <FocusStage
            ballot={ballot}
            tally={tally}
            revealed={revealed}
            source={source}
            locale={locale}
            now={now}
          />
        </>
      ) : null}
    </section>
  );
}

/** A neighbour in the spotlight: enough to recognise it; the row brings it to the middle. */
function Teaser({
  ballot,
  tally,
  answered,
  locale,
}: {
  readonly ballot: DeskBallot;
  readonly tally: Tally;
  readonly answered: boolean;
  readonly locale: Locale;
}) {
  const copy = VOTE_DESK_COPY[locale];
  return (
    <div className={styles.teaser} aria-hidden="true">
      <span className={styles.teaserPlace}>{ballot.place}</span>
      <span className={styles.teaserTitle}>{ballot.title}</span>
      <span className={styles.teaserMeta}>
        {answered ? <span className={styles.teaserDone}>{copy.teaserAnswered}</span> : null}
        {copy.voters(countOf(tally.total, locale))}
      </span>
      <span className={styles.teaserBar} aria-hidden="true">
        {answered
          ? inPrintOrder(tally.segments).map((segment) => (
              <span
                key={segment.id}
                className={`${styles.splitPart} ${palette.tone}`}
                data-tone={toneOf(segment.position)}
                style={{ inlineSize: `${segment.share * 100}%` }}
              />
            ))
          : null}
      </span>
    </div>
  );
}

/** What the ballot says under the keys once the visitor has chosen, per source and state. */
function AfterAnswer({
  source,
  state,
  label,
  percent,
  message,
  signedIn,
  signIn,
  locale,
}: {
  readonly source: DeskSource;
  readonly state: CastState | null;
  readonly label: string;
  readonly percent: number;
  readonly message: string | undefined;
  readonly signedIn: boolean;
  readonly signIn: string;
  readonly locale: Locale;
}) {
  const copy = VOTE_DESK_COPY[locale];
  if (source === 'demo' || state === 'recorded') {
    return (
      <>
        <p className={styles.answered}>{copy.answered(label, percent)}</p>
        <p className={styles.counts}>{copy.kept[source]}</p>
      </>
    );
  }
  if (state === 'casting') return <p className={styles.counts}>{copy.casting}</p>;
  return (
    <>
      <p className={styles.answered}>{copy.chosen(label)}</p>
      <p className={styles.counts}>
        {message ?? copy.toCount}{' '}
        {!signedIn && state !== 'refused' ? (
          <Link className={styles.signIn} href={signIn}>
            {copy.signIn}
          </Link>
        ) : null}
      </p>
    </>
  );
}
