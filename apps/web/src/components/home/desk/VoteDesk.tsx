'use client';

/**
 * The vote desk (docs/HOME_VOTE_DESK.md; docs/HOME_CANVAS_BUILD.md §4.2):
 * "on the table now", a spotlight of the open ballots - one in the middle,
 * answered with one tap, its neighbours sliding to it - and under it a
 * strip, then the ballot's briefing: the chapters its data holds (the
 * results, right now, the map) and its record in full. Scrolling on merges
 * the briefing into the desk (briefing/useLiquidMerge.ts): a drop leaves from
 * under the card, reaches the briefing and floods sideways until the strip
 * is gone. The card's cue scrolls there.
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
import { DEMO_DESK_BRIEFINGS } from '@sync/civic/living-consensus/demo-desk-briefing';
import { tallyOf, type Tally, type TallyOption } from '@sync/civic/living-consensus/tally';
import { homeSectionAttr } from '@sync/civic/press/home-sections';
import { pointForMunicipality } from '@sync/civic/press/israel-map';
import { VOTE_DESK_COPY, type DeskScope } from '@sync/civic/press/VoteDesk.copy';
import { useDeskAnswers } from '@/hooks/useDeskAnswers';
import { useDeskCast, type CastState } from '@/hooks/useDeskCast';
import { useDeskDemo } from '@/hooks/useDeskDemo';
import { useGlide } from '@/hooks/useGlide';
import { useLiveTallies } from '@/hooks/useLiveTallies';
import { localePrefix, type Locale } from '@/lib/i18n';
import { requestLocality } from '@/lib/locality';
import { markPressOrigin } from '@/lib/press-origin';
import {
  DESK_QUERY_FLAG,
  deskSourceOf,
  demoDeskBallots,
  runComplete,
  type DeskBallot,
  type DeskSource,
} from '@/lib/vote-desk';
import { ballotChapters, viewOf, type BriefingView } from './briefing/chapters';
import { DeskBriefing } from './briefing/DeskBriefing';
import { Glyph } from './briefing/icons';
import { LIQUID_FRAME } from './briefing/liquid';
import { LiquidMerge } from './briefing/LiquidMerge';
import { mergePart, useLiquidMerge } from './briefing/useLiquidMerge';
import { toneOf } from './tones';
import { useSignInHref } from './useSignInHref';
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

/** The desk's title row: its name, and its way to every vote. */
function DeskTitle({ locale }: { readonly locale: Locale }) {
  const copy = VOTE_DESK_COPY[locale];
  return (
    <div className={styles.titleRow}>
      <h2 id={DESK_TITLE_ID} className={styles.title}>
        {copy.title}
      </h2>
      <Link className={styles.allVotes} href={`${localePrefix(locale)}/votes`}>
        {copy.allVotes}
      </Link>
    </div>
  );
}

const DESK_TITLE_ID = 'desk-title';

/** While the record's read is in flight: the desk's frame, saying so. */
function DeskWaiting({ locale }: { readonly locale: Locale }) {
  return (
    <section
      className={styles.desk}
      data-section={homeSectionAttr('opening')}
      aria-labelledby={DESK_TITLE_ID}
      aria-busy="true"
    >
      <div className={styles.top}>
        <DeskTitle locale={locale} />
      </div>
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
  const [askedView, setAskedView] = useState<BriefingView | null>(null);
  const briefingHeading = useRef<HTMLHeadingElement>(null);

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
  const scopesGroup = useGlide<HTMLDivElement>(shownScope, locale);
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

  /**
   * The run's end (docs/UI_DELIGHT.md §5.4): every ballot in the scope holds a
   * given answer, one of its own options kept on the device for the demo, a
   * recorded one for the record.
   */
  const runDone = runComplete(inScope, (item) => {
    const mine = choices[item.id];
    if (mine === undefined) return false;
    return source === 'record'
      ? record.states[item.id] === 'recorded'
      : item.options.some((option) => option.id === mine);
  });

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
  /**
   * The chapters the ballot's data holds (briefing/chapters.ts). The record's
   * counts are as of the page's read until the stream merges a count of its
   * own, which carries no instant.
   */
  const chapters = ballot
    ? ballotChapters({
        ballot,
        tally,
        source: {
          origin: source,
          asOf: source === 'record' && live.counts.size === 0 ? printedAt : null,
        },
        trend,
        arrivals: source === 'demo' ? demo.arrivals : [],
        places,
        cuts,
        scopeBallots: inScope,
        mapped: (town) => pointForMunicipality(town) !== null,
        // Only the demo writes briefings today, for its own invented ballots.
        editorial: source === 'demo' ? (DEMO_DESK_BRIEFINGS[ballot.id] ?? null) : null,
      })
    : [];
  const view = viewOf(askedView, chapters);
  const merge = useLiquidMerge(spot.row, `${ballot?.id ?? ''}|${view ?? ''}`);

  /**
   * Scrolls on to the briefing (at a chapter, where one is asked for). From
   * the keyboard the focus follows it to its heading; a pointer's press only
   * scrolls.
   */
  const toBriefing = (focus: boolean, at?: BriefingView) => {
    if (at) setAskedView(at);
    merge.bring();
    if (focus) briefingHeading.current?.focus({ preventScroll: true });
  };

  const summaryTick = demo.tick - (demo.tick % SUMMARY_TICKS);
  const signIn = useSignInHref(locale);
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
              data-cast={itemMine === segment.id && itemCast ? itemCast : undefined}
              aria-pressed={itemMine === segment.id}
              disabled={itemCast === 'casting' || itemCast === 'recorded'}
              onPointerDown={(event) => {
                markPressOrigin(event.currentTarget, event);
              }}
              onClick={(event) => {
                // No pointer (a key, an assistive press): the tone opens from the middle.
                if (event.detail === 0) markPressOrigin(event.currentTarget, null);
                choose(item.id, segment.id);
              }}
            >
              <Glyph name={toneOf(segment.position)} className={styles.keyGlyph} />
              <span>{segment.label}</span>
              {itemMine !== undefined ? (
                <span className={styles.keyShare}>{segment.percent}%</span>
              ) : null}
              {/* The chosen face: the same words in white on the tone, opened from the press. */}
              <span className={styles.keyFace} aria-hidden="true">
                <Glyph name={toneOf(segment.position)} className={styles.keyGlyph} />
                <span>{segment.label}</span>
                {itemMine !== undefined ? (
                  <span className={styles.keyShare}>{segment.percent}%</span>
                ) : null}
              </span>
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
            ) : (
              <p className={styles.veilNote}>{copy.veil}</p>
            )}
            {live && itemChosen && runDone ? (
              <p className={styles.runDone}>{copy.runDone(inScope.length)}</p>
            ) : null}
          </div>
          {live && itemChosen ? (
            runDone ? (
              chapters.length > 0 ? (
                // The run's end points onward: the briefing, at its results.
                <button
                  type="button"
                  className={styles.next}
                  onClick={() => {
                    toBriefing(true, 'gap');
                  }}
                >
                  {copy.toGround}
                  <span aria-hidden="true">↓</span>
                </button>
              ) : null
            ) : inScope.length > 1 ? (
              <button type="button" className={styles.next} onClick={nextUnanswered}>
                {copy.next}
                <span aria-hidden="true">{rtl ? '←' : '→'}</span>
              </button>
            ) : null
          ) : null}
        </div>

        {live && chapters.length > 0 ? (
          // The card's cue: a press scrolls on to the briefing under the desk.
          <button
            type="button"
            className={styles.cue}
            {...mergePart('cue')}
            onClick={(event) => {
              toBriefing(event.detail === 0);
            }}
          >
            <span className={styles.cueMark} aria-hidden="true">
              <svg className={styles.cueRing} viewBox="0 0 36 36">
                <circle className={styles.cueTrack} cx="18" cy="18" r="16" />
                <circle className={styles.cueFill} cx="18" cy="18" r="16" pathLength={1} />
              </svg>
              <Glyph name="down" className={styles.cueGlyph} />
            </span>
            <span>{copy.cue}</span>
          </button>
        ) : null}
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
          closes={((left) => (left ? copy.closes(left) : null))(
            formatTimeLeft(item.endDate, now, locale)
          )}
          locale={locale}
        />
      </div>
    );
  };

  return (
    <section
      className={styles.desk}
      data-section={homeSectionAttr('opening')}
      aria-labelledby={DESK_TITLE_ID}
      style={LIQUID_FRAME}
    >
      <div className={styles.top}>
        <DeskTitle locale={locale} />
        <div ref={scopesGroup} className={styles.scopes} role="group" aria-label={copy.scopesLabel}>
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
              <span className={styles.scopeCount}>
                {countOf(ballots.filter((ballot) => ballot.scope === item).length, locale).text}
              </span>
            </button>
          ))}
        </div>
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
            <div className={styles.after}>
              <p className={styles.veilNote}>{copy.veil}</p>
            </div>
            <span className={styles.cue}>
              <span className={styles.cueMark} />
              <span>{copy.cue}</span>
            </span>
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

      {inScope.length > 1 ? (
        <div ref={merge.nav} className={styles.deskNav}>
          <button
            type="button"
            className={styles.step}
            aria-label={copy.previous}
            onClick={() => {
              move(-1);
            }}
          >
            <Glyph name="back" className={styles.stepGlyph} />
          </button>
          <span className={styles.dots} aria-hidden="true">
            {inScope.map((item, index) => (
              <span key={item.id} className={styles.dot} data-on={index === current || undefined} />
            ))}
          </span>
          <button
            type="button"
            className={styles.step}
            data-ahead="true"
            aria-label={copy.next}
            onClick={() => {
              move(1);
            }}
          >
            <Glyph name="on" className={styles.stepGlyph} />
          </button>
        </div>
      ) : null}

      {ballot && view !== null ? (
        <LiquidMerge
          merge={merge}
          locale={locale}
          teaser={{
            title: ballot.title,
            place: ballot.place,
            voters: copy.voters(countOf(tally.total, locale)),
            closes: ((left) => (left ? copy.closes(left) : null))(
              formatTimeLeft(ballot.endDate, now, locale)
            ),
          }}
        >
          <DeskBriefing
            key={ballot.id}
            locale={locale}
            rtl={rtl}
            ballot={ballot}
            tally={tally}
            options={options}
            revealed={revealed}
            chapters={chapters}
            view={view}
            onView={setAskedView}
            source={source}
            now={now}
            trendHours={deskTrendHours()}
            scopeBallots={inScope}
            answers={choices}
            heading={briefingHeading}
          />
        </LiquidMerge>
      ) : null}
    </section>
  );
}

/**
 * A neighbour in the spotlight, as the board's side card: where it stands (a
 * Knesset bill's stage, a town's name), its question, how many have voted,
 * and when it closes - or that the visitor has answered it. Display only:
 * the row brings it to the middle.
 */
function Teaser({
  ballot,
  tally,
  answered,
  closes,
  locale,
}: {
  readonly ballot: DeskBallot;
  readonly tally: Tally;
  readonly answered: boolean;
  readonly closes: string | null;
  readonly locale: Locale;
}) {
  const copy = VOTE_DESK_COPY[locale];
  const where =
    ballot.scope === 'knesset' && ballot.stage ? copy.stages[ballot.stage] : ballot.place;
  return (
    <div className={styles.teaser} aria-hidden="true">
      <span className={styles.teaserPlace}>{where}</span>
      <span className={styles.teaserTitle}>{ballot.title}</span>
      <span className={styles.teaserVoters}>{copy.voters(countOf(tally.total, locale))}</span>
      {answered || closes ? (
        <span className={styles.teaserMark} data-done={answered || undefined}>
          {answered ? copy.teaserAnswered : closes}
        </span>
      ) : null}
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
        <p className={styles.answered}>
          {copy.answered(label)}{' '}
          {/* Live, so shown and not announced: every reading would speak it again
              (docs/UI_DELIGHT.md §5.5). The keys carry each share in their names. */}
          <span aria-hidden="true">{copy.agreed(percent)}</span>
        </p>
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
