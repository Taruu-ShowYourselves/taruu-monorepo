'use client';

/**
 * The vote desk (docs/HOME_VOTE_DESK.md): one open ballot, answered with one
 * tap, standing on its background - the public seated in the chamber, the
 * populations behind the answers, the trend and the answers coming in.
 *
 * One port, two adapters (§5). The demo's ballots, counts and arrivals come
 * from the invented clock and its answers stay on the device; the record's
 * ballots come from the read, its counts from the live stream, and its
 * answers go through the site's one casting path (`useDeskCast`).
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { breakdownOf, type BreakdownTable } from '@sync/civic/living-consensus/breakdown';
import { apportion, seatOwners } from '@sync/civic/living-consensus/chamber';
import { countOf, formatTimeLeft } from '@sync/civic/living-consensus/civic-format';
import { demoReadingAt } from '@sync/civic/living-consensus/demo-booth';
import {
  DEMO_DESK,
  DEMO_DESK_PACE,
  deskLandedToday,
  deskTrendHours,
  deskTrendOf,
  type DeskDemoVote,
} from '@sync/civic/living-consensus/demo-desk';
import { tallyOf, type Tally, type TallyOption } from '@sync/civic/living-consensus/tally';
import { VOTE_DESK_COPY, type DeskScope } from '@sync/civic/press/VoteDesk.copy';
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
import { printOrderOf, toneOf } from './tones';
import styles from './VoteDesk.module.css';

interface VoteDeskProps {
  readonly locale: Locale;
  /** The deployment's source; `?demo=1` / `?demo=0` overrides it on the client. */
  readonly configured: DeskSource;
  readonly recordBallots: readonly DeskBallot[];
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
const ARRIVALS_SHOWN = 7;
/** Ticks between the screen reader's summaries of the count: one a minute. */
const SUMMARY_TICKS = Math.round(60_000 / DEMO_DESK_PACE.tickMs);

export function VoteDesk({
  locale,
  configured,
  recordBallots,
  startTick,
  printedAt,
}: VoteDeskProps) {
  const copy = VOTE_DESK_COPY[locale];
  const rtl = locale === 'he';
  const [source, setSource] = useState<DeskSource>(configured);
  const [scope, setScope] = useState<DeskScope>('knesset');
  const [at, setAt] = useState(0);
  const [now, setNow] = useState(printedAt);

  useEffect(() => {
    const flag = new URLSearchParams(window.location.search).get(DESK_QUERY_FLAG) ?? undefined;
    const chosen = deskSourceOf(flag, configured, false);
    if (chosen !== configured) {
      setSource(chosen);
      setAt(0);
    }
  }, [configured]);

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
  const ballot = inScope[Math.min(at, Math.max(0, inScope.length - 1))];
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

  const move = (step: number) => {
    if (inScope.length === 0) return;
    setAt((current) => (current + step + inScope.length) % inScope.length);
  };

  const nextUnanswered = () => {
    const ahead = inScope.findIndex((item, index) => index > at && choices[item.id] === undefined);
    const first = inScope.findIndex((item) => choices[item.id] === undefined);
    const target = ahead >= 0 ? ahead : first;
    if (target >= 0 && target !== at) setAt(target);
    else move(1);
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
          ) : null}
          {source === 'demo' ? <span className={styles.demoMark}>{copy.demoMark}</span> : null}
        </p>
        {source === 'demo' ? (
          <p className={styles.srOnly} aria-live="polite">
            {copy.pulse(countOf(deskLandedToday(summaryTick), locale))}
          </p>
        ) : null}
      </div>

      {ballot ? (
        <article className={styles.ballot} data-revealed={revealed}>
          <p className={styles.where}>
            <span className={styles.place}>{ballot.place}</span>
            {ballot.stage ? <span>{copy.stages[ballot.stage]}</span> : null}
            {left ? <span>{copy.closes(left)}</span> : null}
          </p>
          <h1 id="desk-question" className={styles.question}>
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
                <span className={styles.keyLabel}>{segment.label}</span>
                {revealed ? <span className={styles.keyShare}>{segment.percent}%</span> : null}
              </button>
            ))}
          </div>

          <div className={styles.after} aria-live="polite">
            {chosen ? (
              <AfterAnswer
                source={source}
                state={castState}
                label={chosen.label}
                percent={chosen.percent}
                message={ballot ? record.messages[ballot.id] : undefined}
                signedIn={record.signedIn}
                signIn={signIn}
                locale={locale}
              />
            ) : (
              <p className={styles.counts}>{copy.veil}</p>
            )}
          </div>

          <nav className={styles.queueNav} aria-label={copy.queueTitle}>
            <button
              type="button"
              className={styles.navBack}
              onClick={() => {
                move(-1);
              }}
              aria-label={copy.previous}
            >
              <span aria-hidden="true">{rtl ? '→' : '←'}</span>
            </button>
            <span className={styles.navAt}>{copy.position(at + 1, inScope.length)}</span>
            <button
              type="button"
              className={styles.navNext}
              data-ready={revealed}
              onClick={nextUnanswered}
            >
              {copy.next}
            </button>
          </nav>
        </article>
      ) : (
        <article className={styles.ballot}>
          <p className={styles.brief}>{copy.empty(copy.scopes[shownScope])}</p>
        </article>
      )}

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
          trendHours={deskTrendHours()}
          arrivals={
            source === 'demo'
              ? demo.arrivals
                  .filter((arrival) => inScope.some((item) => item.id === arrival.voteId))
                  .slice(0, ARRIVALS_SHOWN)
              : []
          }
          queue={inScope}
          current={ballot.id}
          answers={choices}
          tallyFor={tallyFor}
          onPick={(id) => {
            setAt(
              Math.max(
                0,
                inScope.findIndex((item) => item.id === id)
              )
            );
          }}
        />
      ) : null}
    </section>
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
