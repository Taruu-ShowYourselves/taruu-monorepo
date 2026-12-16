'use client';

/**
 * The vote desk (docs/HOME_VOTE_DESK.md): a spotlight of the open ballots -
 * one in the middle, answered with one tap, its neighbours to either side -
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
  type MouseEvent,
  type PointerEvent,
} from 'react';
import Link from 'next/link';
import { press } from '@sync/design-tokens';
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
import { useLedger } from '@/components/press/home/LiveLedger';
import { CARD_DETENTS, sidewaysWheel } from '@/components/press/sections/sidewaysWheel';
import { useDeskAnswers } from '@/hooks/useDeskAnswers';
import { useDeskCast, type CastState } from '@/hooks/useDeskCast';
import { useDeskDemo } from '@/hooks/useDeskDemo';
import { useLiveTallies } from '@/hooks/useLiveTallies';
import { localePrefix, type Locale } from '@/lib/i18n';
import {
  DESK_QUERY_FLAG,
  deskSourceOf,
  demoDeskBallots,
  type DeskBallot,
  type DeskSource,
} from '@/lib/vote-desk';
import { DeskGround } from './DeskGround';
import { speedOf, stepsOfDrag, type DragSample } from './drag';
import { inPrintOrder, printOrderOf, toneOf } from './tones';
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
/** The spotlight's reach to each side of the ballot in the middle. */
const REACH = 2;
/** How far a drag travels before it moves the spotlight, in CSS pixels. */
const SWIPE_PX = 48;
/** Pointer readings a drag keeps: enough for its newest speed. */
const DRAG_SAMPLES = 32;

/** A drag in flight: where it began, its readings, one step's width, and whether it has taken the row. */
interface DragState {
  readonly x0: number;
  readonly samples: DragSample[];
  readonly pitch: number;
  held: boolean;
}

/** One step along the spotlight: a neighbour's slot and the gap before it. */
const pitchOf = (row: HTMLElement): number => {
  const slot = row.querySelector<HTMLElement>('[data-slot="ahead"], [data-slot="back"]');
  const gap = parseFloat(getComputedStyle(row).columnGap) || 0;
  return slot ? slot.getBoundingClientRect().width + gap : row.getBoundingClientRect().width / 4;
};

type Slot = 'far-back' | 'back' | 'ahead' | 'far-ahead';

/** The side cards around the ballot at `at`: each neighbour once, never the middle one twice. */
const neighboursOf = (at: number, count: number): { slot: Slot; index: number }[] => {
  // The near slots claim their ballots first, so a short list never loses a
  // near neighbour to a far one.
  const slots: [number, Slot][] = [
    [-1, 'back'],
    [1, 'ahead'],
    [-2, 'far-back'],
    [2, 'far-ahead'],
  ];
  const seen = new Set<number>([at]);
  return slots
    .filter(([offset]) => Math.abs(offset) <= REACH)
    .flatMap(([offset, slot]) => {
      const index = (((at + offset) % count) + count) % count;
      if (count < 2 || seen.has(index)) return [];
      seen.add(index);
      return [{ slot, index }];
    });
};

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
  const [at, setAt] = useState(0);
  const [came, setCame] = useState<'ahead' | 'back' | null>(null);
  const [now, setNow] = useState(printedAt);
  const spotlight = useRef<HTMLDivElement>(null);
  const drag = useRef<DragState | null>(null);
  /** Set by a recognised drag: the click its pointer-up fires is not a press. */
  const swiped = useRef(false);
  const question = useRef<HTMLHeadingElement>(null);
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
  const current = Math.min(at, Math.max(0, inScope.length - 1));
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

  const goTo = (index: number, from: 'ahead' | 'back') => {
    setCame(from);
    setAt(index);
  };

  // Moving the spotlight unmounts what had focus: the ballot that comes to
  // the middle takes it, at its question.
  useEffect(() => {
    if (came !== null) question.current?.focus({ preventScroll: true });
  }, [came, at]);
  /** Moves the spotlight `steps` ballots: positive along the reading direction. */
  const move = (steps: number) => {
    if (inScope.length < 2 || steps === 0) return;
    const count = inScope.length;
    goTo((((current + steps) % count) + count) % count, steps > 0 ? 'ahead' : 'back');
  };
  const moveRef = useRef(move);
  moveRef.current = move;

  // A sideways wheel or trackpad push moves one ballot (the kit's detents).
  useEffect(() => {
    const row = spotlight.current;
    if (!row) return undefined;
    const onWheel = sidewaysWheel({
      ...CARD_DETENTS,
      direction: rtl ? 'rtl' : 'ltr',
      onStep: (forward) => moveRef.current(forward ? 1 : -1),
    });
    row.addEventListener('wheel', onWheel, { passive: false });
    return () => row.removeEventListener('wheel', onWheel);
  }, [rtl]);
  const nextUnanswered = () => {
    const ahead = inScope.findIndex(
      (item, index) => index > current && choices[item.id] === undefined
    );
    const first = inScope.findIndex((item) => choices[item.id] === undefined);
    const target = ahead >= 0 ? ahead : first;
    if (target >= 0 && target !== current) goTo(target, 'ahead');
    else move(1);
  };

  /** Arrow keys move the spotlight the way the page reads. */
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    const forward = (event.key === 'ArrowLeft') === rtl;
    move(forward ? 1 : -1);
    event.preventDefault();
  };
  /*
   * The drag: the row follows the pointer once it has travelled past the
   * threshold (a press stays a press, so the pointer is captured only then),
   * and the release moves as many ballots as its travel and speed carry
   * (`stepsOfDrag`). Pulled toward increasing x, the row brings what lies
   * toward decreasing x: ahead in Hebrew, back in English.
   */
  const pull = (row: HTMLElement, px: number) => row.style.setProperty('--drag', `${px}px`);
  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    // A new press starts clean: only the click that ends a drag is swallowed,
    // even when that click never came.
    swiped.current = false;
    if (event.button !== 0) return;
    drag.current = {
      x0: event.clientX,
      samples: [{ x: event.clientX, t: event.timeStamp }],
      pitch: pitchOf(event.currentTarget),
      held: false,
    };
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const held = drag.current;
    if (!held) return;
    const travelled = event.clientX - held.x0;
    held.samples.push({ x: event.clientX, t: event.timeStamp });
    if (held.samples.length > DRAG_SAMPLES) held.samples.shift();
    if (!held.held) {
      if (Math.abs(travelled) < SWIPE_PX) return;
      held.held = true;
      try {
        event.currentTarget.setPointerCapture(event.pointerId);
      } catch {
        // A pointer that has already ended cannot be captured; the drag goes on uncaptured.
      }
      event.currentTarget.dataset.dragging = 'true';
    }
    pull(event.currentTarget, travelled);
  };
  const release = (event: PointerEvent<HTMLDivElement>, cancelled: boolean) => {
    const held = drag.current;
    drag.current = null;
    const row = event.currentTarget;
    delete row.dataset.dragging;
    pull(row, 0);
    if (!held?.held || cancelled) return;
    swiped.current = true;
    const steps = stepsOfDrag(event.clientX - held.x0, speedOf(held.samples), {
      thresholdPx: SWIPE_PX,
      pitchPx: held.pitch,
      throwMs: press.motion.durationRevealMs,
      count: inScope.length,
    });
    move(rtl ? steps : -steps);
  };
  const onPointerUp = (event: PointerEvent<HTMLDivElement>) => release(event, false);
  const onClickCapture = (event: MouseEvent<HTMLDivElement>) => {
    if (!swiped.current) return;
    swiped.current = false;
    event.preventDefault();
    event.stopPropagation();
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
  const neighbours = neighboursOf(current, inScope.length);
  const teaser = (slot: Slot) => {
    const found = neighbours.find((item) => item.slot === slot);
    const item = found ? inScope[found.index] : undefined;
    if (!found || !item) return <span className={styles.teaserGap} data-slot={slot} />;
    return (
      <Teaser
        key={item.id}
        slot={slot}
        ballot={item}
        tally={tallyFor(item)}
        answered={choices[item.id] !== undefined}
        locale={locale}
        onPick={() => {
          goTo(found.index, slot === 'ahead' || slot === 'far-ahead' ? 'ahead' : 'back');
        }}
      />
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
                setCame(null);
                setAt(0);
              }}
            >
              {copy.scopes[item]}
            </button>
          ))}
        </div>
        <p className={styles.pulse}>
          <span className={styles.pulseDot} aria-hidden="true" />
          {today !== null ? (
            <span aria-hidden="true">{copy.pulse(countOf(today, locale))}</span>
          ) : ledger ? (
            <span>{copy.openNow(countOf(ledger.readout.votesOpen, locale))}</span>
          ) : null}
          {source === 'demo' ? <span className={styles.demoMark}>{copy.demoMark}</span> : null}
        </p>
        {source === 'demo' ? (
          <p className={styles.srOnly} aria-live="polite">
            {copy.pulse(countOf(deskLandedToday(summaryTick), locale))}
          </p>
        ) : null}
      </div>

      <div
        ref={spotlight}
        className={styles.spotlight}
        role="group"
        aria-label={copy.spotlightLabel}
        onKeyDown={onKeyDown}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onClickCapture={onClickCapture}
        onPointerCancel={(event) => {
          release(event, true);
        }}
      >
        {teaser('far-back')}
        {teaser('back')}
        {ballot ? (
          <article
            key={ballot.id}
            className={styles.ballot}
            data-revealed={revealed}
            data-came={came ?? undefined}
          >
            <p className={styles.where}>
              <span className={styles.place}>{ballot.place}</span>
              {ballot.stage ? <span>{copy.stages[ballot.stage]}</span> : null}
              {left ? <span>{copy.closes(left)}</span> : null}
              <span className={styles.whereAt}>{copy.position(current + 1, inScope.length)}</span>
            </p>
            <h1 id="desk-question" ref={question} tabIndex={-1} className={styles.question}>
              {ballot.title}
            </h1>
            {ballot.brief ? <p className={styles.brief}>{ballot.brief}</p> : null}

            <div className={styles.console} role="group" aria-label={copy.answersLabel}>
              {tally.segments.map((segment) => (
                <button
                  key={segment.id}
                  type="button"
                  className={styles.key}
                  data-tone={toneOf(segment.position)}
                  aria-pressed={mine === segment.id}
                  disabled={castState === 'casting' || castState === 'recorded'}
                  onClick={() => {
                    choose(ballot.id, segment.id);
                  }}
                >
                  <span className={styles.lamp} aria-hidden="true" />
                  <span>{segment.label}</span>
                  {revealed ? <span className={styles.keyShare}>{segment.percent}%</span> : null}
                </button>
              ))}
            </div>

            <div className={styles.after}>
              <div className={styles.afterText} aria-live="polite">
                {chosen ? (
                  <AfterAnswer
                    source={source}
                    state={castState}
                    label={chosen.label}
                    percent={chosen.percent}
                    message={record.messages[ballot.id]}
                    signedIn={record.signedIn}
                    signIn={signIn}
                    locale={locale}
                  />
                ) : null}
              </div>
              {revealed && inScope.length > 1 ? (
                <button type="button" className={styles.next} onClick={nextUnanswered}>
                  {copy.next}
                  <span aria-hidden="true">{rtl ? '←' : '→'}</span>
                </button>
              ) : null}
            </div>
          </article>
        ) : (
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
                    setCame(null);
                    setAt(0);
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
        )}
        {teaser('ahead')}
        {teaser('far-ahead')}
      </div>

      {ballot ? (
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
      ) : null}
    </section>
  );
}

/** A neighbour in the spotlight: enough to recognise it, one press to bring it to the middle. */
function Teaser({
  slot,
  ballot,
  tally,
  answered,
  locale,
  onPick,
}: {
  readonly slot: Slot;
  readonly ballot: DeskBallot;
  readonly tally: Tally;
  readonly answered: boolean;
  readonly locale: Locale;
  readonly onPick: () => void;
}) {
  const copy = VOTE_DESK_COPY[locale];
  return (
    <button type="button" className={styles.teaser} data-slot={slot} onClick={onPick}>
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
                className={styles.splitPart}
                data-tone={toneOf(segment.position)}
                style={{ inlineSize: `${segment.share * 100}%` }}
              />
            ))
          : null}
      </span>
    </button>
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
