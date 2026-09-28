/**
 * The zero-DOM surface's day (docs/ZERO_DOM.md §4): the civic section's variants
 * (docs/CIVIC_VOTES_SECTION.md §5) composed as model screens. Each variant is the
 * section's own composition - `composeQueue`, `composeHeadlines`, `composeBoard`,
 * `composeDuel`, the closed record - set as a run of screens; nothing here ranks,
 * filters or counts on its own, and no open ballot's tally is read.
 *
 * A screen's answers either answer its ballot (a question screen) or open another
 * screen (`opens`: a choice's id to the screen it opens) - a pick is navigation,
 * never recorded.
 */

import type { CivicVotesCopy } from '@/components/press/sections/civic-votes/copy';
import { sourceFacts } from '@/components/press/sections/civic-votes/source-facts';
import type { Locale } from '@/lib/i18n';
import type { CivicBallot } from '@/lib/living-consensus/ballot';
import {
  agree,
  countOf,
  formatCivicDay,
  formatTimeLeft,
} from '@/lib/living-consensus/civic-format';
import {
  composeBoard,
  composeDuel,
  composeHeadlines,
  composeQueue,
} from '@/lib/living-consensus/civic-votes';
import { composeNotices } from '@/lib/living-consensus/notice';
import { isUnanswered, sharesOf, type ClosedRecord } from '@/lib/living-consensus/closed';
import { CIVIC_VOTES } from '@/lib/living-consensus/params';
import type { ScreenContent } from '@/lib/zero-dom/layout';
import { ZERO_DOM_LIMITS, type Version } from '@/lib/zero-dom/limits';

/** The section's variants the surface sets as a day, named by the versions table. */
export type DayVariant = Version['variant'];

export interface Civic {
  readonly municipality: string;
  /** Every open ballot of the town; each variant composes its own selection. */
  readonly open: readonly CivicBallot[];
  /** The open ballots could not be read; `open` is empty for that reason, not for want of questions. */
  readonly unavailable: boolean;
  readonly record: ClosedRecord | null;
}

export interface DayScreen {
  /** The screen's root identity; its pages are `<id>.<page>`. */
  readonly id: string;
  /** The open ballot a question screen asks; null on every other screen. */
  readonly ballot: CivicBallot | null;
  readonly content: ScreenContent;
  /** A choice's id to the root of the screen it opens. */
  readonly opens: Readonly<Record<string, string>>;
  /** A choice's id to the readable site's page it leaves for (locale-relative). */
  readonly leaves?: Readonly<Record<string, string>>;
  /** A choice's id to what it does on the surface itself. */
  readonly acts?: Readonly<Record<string, SurfaceAct>>;
  /**
   * An off-run screen, reached only through a choice, and the screens a step
   * forward or back leads to from it; a screen without steps is on the day's
   * run, stepped through in order.
   */
  readonly steps?: { readonly forward: string; readonly back: string };
}

/** The surface's own words; everything else is the civic section's copy. */
export interface SurfaceWords {
  readonly open: (count: number) => string;
  /** The first question's line: the one gesture that answers, and that passing is fine. */
  readonly teach: string;
  /** The town has no open question now. */
  readonly none: (town: string) => string;
}

export const SURFACE_WORDS: Record<Locale, SurfaceWords> = {
  he: {
    teach: 'לחצו על צורה כדי לענות · לא נוגע לכם? גללו הלאה',
    open: (count) =>
      agree('he', countOf(count, 'he'), {
        one: 'שאלה אחת פתוחה עכשיו. גללו כדי להתחיל.',
        other: `${countOf(count, 'he').text} שאלות פתוחות עכשיו. גללו כדי להתחיל.`,
      }),
    none: (town) => `אין כרגע שאלות פתוחות ב${town}. מה שהוכרע - בהמשך.`,
  },
  en: {
    teach: 'Tap a shape to answer · Not your concern? Scroll on',
    open: (count) =>
      agree('en', countOf(count, 'en'), {
        one: 'One question is open now. Scroll to start.',
        other: `${countOf(count, 'en').text} questions are open now. Scroll to start.`,
      }),
    none: (town) => `${town} has no open question right now. What was decided follows.`,
  },
};

export interface DayInput {
  readonly civic: Civic;
  readonly locale: Locale;
  readonly copy: CivicVotesCopy;
  readonly words: SurfaceWords;
  /** A headline's size against the type floor (the version's emphasis). */
  readonly titleScale: number;
  readonly now: number;
}

export const joined = (...parts: readonly (string | null | false)[]) =>
  parts.filter(Boolean).join(' · ');

/**
 * A question's line under its headline: on the day's first question, how to
 * answer (and that passing is fine); after it, what the neighbours' post
 * gathered, else the section's prompt.
 */
export function said(input: DayInput, ballot: CivicBallot, first: boolean): string {
  const { copy, locale, words } = input;
  if (first) return words.teach;
  return (ballot.source && sourceFacts(copy, ballot.source, locale)) ?? copy.prompt;
}

/** An open question, answered on its own screen. */
export function question(
  input: DayInput,
  ballot: CivicBallot,
  header: string | null,
  scale: number,
  line: string | null
): DayScreen {
  const { copy, locale, now } = input;
  const left = formatTimeLeft(ballot.vote.endDate, now, locale);
  const { participants } = ballot.vote;
  return {
    id: ballot.vote.id,
    ballot,
    content: {
      header: joined(
        header,
        left ? copy.closes(left) : null,
        participants > 0 && copy.answeredCount(countOf(participants, locale))
      ),
      title: ballot.vote.title,
      titleScale: scale,
      body: line ? [line] : [],
      answers: ballot.options,
    },
    opens: {},
  };
}

/**
 * What a choice does on the surface itself: read the day of another town, or
 * ask the device where it is (the answer stays on the device).
 */
export type SurfaceAct =
  | { readonly kind: 'town'; readonly town: string }
  | { readonly kind: 'locate' };

/**
 * A choice: it opens a screen of the site, leaves for a page of the readable
 * site, or acts on the surface - exactly one of them.
 */
export type Pick =
  | { readonly id: string; readonly label: string; readonly opens: string }
  | { readonly id: string; readonly label: string; readonly leaves: string }
  | { readonly id: string; readonly label: string; readonly acts: SurfaceAct };

/** A screen of choices, each opening the screen, leaving for the page, or acting as it names. */
export function choices(
  id: string,
  content: Omit<ScreenContent, 'answers'>,
  picks: readonly Pick[]
): DayScreen {
  const opens = picks.flatMap((pick) => ('opens' in pick ? [[pick.id, pick.opens]] : []));
  const leaves = picks.flatMap((pick) => ('leaves' in pick ? [[pick.id, pick.leaves]] : []));
  const acts = picks.flatMap((pick) => ('acts' in pick ? [[pick.id, pick.acts] as const] : []));
  return {
    id,
    ballot: null,
    content: { ...content, answers: picks.map(({ id: pick, label }) => ({ id: pick, label })) },
    opens: Object.fromEntries(opens),
    ...(leaves.length ? { leaves: Object.fromEntries(leaves) } : {}),
    ...(acts.length ? { acts: Object.fromEntries(acts) } : {}),
  };
}

/** A scope's record: what was decided in a town, or in the Knesset. */
export interface RecordScope {
  /** The root of the record's summary screen. */
  readonly id: string;
  /** The scope as the record's header names it. */
  readonly name: string;
  readonly closed: ClosedRecord | null;
}

/** The town's record, under the day. */
const record = (input: DayInput, toOpen: string | null) =>
  recordOf(
    input,
    { id: 'record', name: input.civic.municipality, closed: input.civic.record },
    toOpen
  );

/** What was decided: the window's count, then the latest closures with their results. */
export function recordOf(input: DayInput, scope: RecordScope, toOpen: string | null): DayScreen[] {
  const { copy, locale, titleScale } = input;
  const { closed } = scope;
  if (!closed) return [];
  const days = countOf(CIVIC_VOTES.record.windowDays, locale);
  const summary = choices(
    scope.id,
    {
      header: joined(copy.recordTitle, scope.name),
      title: closed.closed
        ? copy.recordSummary(
            countOf(closed.unanswered, locale),
            countOf(closed.closed, locale),
            days
          )
        : copy.recordEmpty(days),
      titleScale,
      body: [],
    },
    toOpen ? [{ id: 'to-open', label: copy.toOpen, opens: toOpen }] : []
  );
  const decided = closed.recent.map((ballot): DayScreen => {
    const shares = sharesOf(ballot);
    const day = formatCivicDay(ballot.closedAt, locale);
    const empty = isUnanswered(ballot);
    return {
      id: `d-${ballot.id}`,
      ballot: null,
      content: {
        header: joined(
          day && copy.closedOn(day),
          !empty && copy.answeredCount(countOf(ballot.participants, locale))
        ),
        title: ballot.title,
        titleScale,
        body: empty ? [copy.closedEmpty] : [],
        results: empty
          ? []
          : ballot.results.map((result, index) => ({
              label: result.label,
              figure: `${countOf(result.votes, locale).text} · ${Math.round(shares[index] * 100)}%`,
              share: shares[index],
            })),
      },
      opens: {},
    };
  });
  return [summary, ...decided];
}

/** V1 Next Question: the day's queue one question at a time, then the record. */
function next(input: DayInput): DayScreen[] {
  const { civic, copy, words, titleScale, now } = input;
  const { queue } = composeQueue(civic.open, now);
  const cover: DayScreen = {
    id: 'cover',
    ballot: null,
    content: {
      header: joined(copy.kicker, civic.municipality),
      body: [words.open(queue.length), words.teach],
    },
    opens: {},
  };
  const asked = queue.map((ballot, index) =>
    question(input, ballot, null, titleScale, said(input, ballot, index === 0))
  );
  // The day is finite: it ends, says so, and offers what was decided.
  const end = choices(
    'day-end',
    { header: joined(copy.kicker, civic.municipality), body: [copy.duelDone] },
    civic.record ? [{ id: 'to-record', label: copy.toRecord, opens: 'record' }] : []
  );
  return [cover, ...asked, end, ...record(input, queue[0]?.vote.id ?? null)];
}

/**
 * V5 Headline Ballot: the lead at the version's headline size, the features
 * with `featureLift` of its lift above the floor, the briefs as one screen of
 * choices, each opening its question at the floor.
 */
function headline(input: DayInput): DayScreen[] {
  const { civic, copy, titleScale, now } = input;
  const { featureLift } = ZERO_DOM_LIMITS.layout;
  const { lead, features, briefs } = composeHeadlines(civic.open, now);
  const told = [
    ...lead.map((ballot, index) =>
      question(input, ballot, copy.kicker, titleScale, said(input, ballot, index === 0))
    ),
    ...features.map((ballot) =>
      question(
        input,
        ballot,
        copy.kicker,
        1 + (titleScale - 1) * featureLift,
        said(input, ballot, false)
      )
    ),
  ];
  if (!briefs.length) return [...told, ...record(input, null)];
  const index = choices(
    'briefs',
    { header: joined(copy.kicker, civic.municipality), body: [copy.deck] },
    briefs.map((ballot) => ({
      id: ballot.vote.id,
      label: ballot.vote.title,
      opens: ballot.vote.id,
    }))
  );
  const asked = briefs.map((ballot) =>
    question(input, ballot, copy.kicker, 1, said(input, ballot, false))
  );
  return [...told, index, ...asked, ...record(input, null)];
}

/** V7 What Was Decided: the record first, then the questions still open before they close too. */
function decidedFirst(input: DayInput): DayScreen[] {
  const { civic, now } = input;
  const { queue } = composeQueue(civic.open, now);
  const asked = queue.map((ballot, index) =>
    question(input, ballot, null, 1, said(input, ballot, index === 0))
  );
  const told = record(input, queue[0]?.vote.id ?? null);
  return told.length ? [...told, ...asked] : next(input);
}

/**
 * V2 Closing Board: one screen per horizon - its questions as choices, each with
 * its time left - then every listed question in deadline order.
 */
function closing(input: DayInput): DayScreen[] {
  const { civic, copy, locale, now } = input;
  const groups = composeBoard(civic.open, now);
  const boards = groups.map(({ horizon, rows, more }) =>
    choices(
      `h-${horizon}`,
      {
        header: joined(
          copy.horizons[horizon],
          civic.municipality,
          more > 0 && copy.more(countOf(more, locale).text)
        ),
        body: [],
      },
      rows.map((ballot) => {
        const left = formatTimeLeft(ballot.vote.endDate, now, locale);
        return {
          id: ballot.vote.id,
          label: joined(ballot.vote.title, left && copy.closes(left)),
          opens: ballot.vote.id,
        };
      })
    )
  );
  const asked = groups
    .flatMap(({ rows }) => rows)
    .map((ballot, index) => question(input, ballot, null, 1, said(input, ballot, index === 0)));
  return [...boards, ...asked, ...record(input, null)];
}

/** V10 The Noticeboard: the head of the queue as notices addressed to the town. */
function noticeboard(input: DayInput): DayScreen[] {
  const { civic, copy, titleScale, now } = input;
  const pinned = composeNotices(civic.open, now).notices;
  const cover: DayScreen = {
    id: 'cover',
    ballot: null,
    content: { header: copy.noticeTitle, body: [copy.noticeDeck] },
    opens: {},
  };
  const notices = pinned.map((ballot) =>
    question(input, ballot, copy.noticeTo(civic.municipality), titleScale, copy.noticeHow)
  );
  return [cover, ...notices, ...record(input, null)];
}

/**
 * V8 This or That: one pass through the queue, two at a time, as the section's
 * first pass runs it (`composeDuel`, sides alternating by round). A pick opens
 * its question off the day's run: a step forward from it goes on to the next
 * round, a step back returns to its pair. "Neither" goes on to the next round;
 * a round of one asks its question outright. The pass ends on a screen that
 * says so and offers it again, then the record.
 */
function duel(input: DayInput): DayScreen[] {
  const { civic, copy, now } = input;
  const ranked = composeQueue(civic.open, now).queue;
  const none = { has: () => false };
  const rounds: (readonly CivicBallot[])[] = [];
  const seen = new Set<string>();
  for (let round = 0; ; round += 1) {
    const { pair } = composeDuel(ranked, none, seen, round);
    if (!pair.length) break;
    rounds.push(pair);
    pair.forEach((ballot) => seen.add(ballot.vote.id));
  }
  const roundId = (round: number) => {
    const pair = rounds[round];
    if (!pair) return 'pass-end';
    return pair.length === 1 ? pair[0].vote.id : `pair-${round}`;
  };
  const run = rounds.map((pair, round): DayScreen => {
    const [only] = pair;
    if (pair.length === 1 && only) {
      return question(input, only, copy.duelLastInPass, 1, said(input, only, false));
    }
    // The first pair says what a pick does; the rest are the same gesture.
    const body = round === 0 ? [copy.duelDeck] : [];
    return choices(`pair-${round}`, { header: copy.duelPrompt, body }, [
      ...pair.map((ballot) => ({
        id: ballot.vote.id,
        label: ballot.vote.title,
        opens: ballot.vote.id,
      })),
      { id: 'neither', label: copy.duelNeither, opens: roundId(round + 1) },
    ]);
  });
  const end = choices('pass-end', { header: copy.duelPrompt, body: [copy.duelDone] }, [
    { id: 'again', label: copy.duelAgain, opens: roundId(0) },
  ]);
  const picked = rounds.flatMap((pair, round) =>
    pair.length === 1
      ? []
      : pair.map(
          (ballot): DayScreen => ({
            ...question(input, ballot, null, 1, said(input, ballot, false)),
            steps: { forward: roundId(round + 1), back: `pair-${round}` },
          })
        )
  );
  return [...run, end, ...record(input, null), ...picked];
}

/**
 * Where a choice leads once the day is laid out: its screen, or - when that
 * screen was left out because no page holds it at the floor - the readable
 * site's page for the question it asks.
 */
export type Destination =
  | { readonly kind: 'screen'; readonly root: string }
  | { readonly kind: 'readable'; readonly voteId: string };

export function destinationOf(
  target: string,
  laidOut: ReadonlySet<string>,
  questions: ReadonlySet<string>
): Destination | null {
  if (laidOut.has(target)) return { kind: 'screen', root: target };
  if (questions.has(target)) return { kind: 'readable', voteId: target };
  return null;
}

/**
 * The steps of off-run screens once the site is laid out: a step that leads to
 * a screen no page could hold goes on to where that screen's own step leads -
 * its steps off the run, its neighbour on it - so no step goes nowhere.
 */
export function laidOutSteps(
  site: readonly DayScreen[],
  laidOut: ReadonlySet<string>
): DayScreen[] {
  const byId = new Map(site.map((screen) => [screen.id, screen]));
  const run = site.filter(({ steps }) => !steps).map(({ id }) => id);
  const onward = (target: string, way: 'forward' | 'back'): string => {
    const seen = new Set<string>();
    let at: string | undefined = target;
    while (at && !laidOut.has(at) && !seen.has(at)) {
      seen.add(at);
      const screen = byId.get(at);
      if (!screen) break;
      at = screen.steps ? screen.steps[way] : run[run.indexOf(at) + (way === 'forward' ? 1 : -1)];
    }
    return at && laidOut.has(at) ? at : target;
  };
  return site.map((screen) =>
    screen.steps
      ? {
          ...screen,
          steps: {
            forward: onward(screen.steps.forward, 'forward'),
            back: onward(screen.steps.back, 'back'),
          },
        }
      : screen
  );
}

const COMPOSERS: Record<DayVariant, (input: DayInput) => DayScreen[]> = {
  next,
  headline,
  record: decidedFirst,
  closing,
  noticeboard,
  duel,
};

/**
 * The day of a variant: its run in the order it is stepped through, then its
 * off-run screens, each screen knowing its place in the run (the rail). With nothing open -
 * none now, or none readable - every variant opens on one notice saying which,
 * followed by the record.
 */
export const composeDay = (variant: DayVariant, input: DayInput): DayScreen[] =>
  placed(dayOf(variant, input));

/**
 * Each screen's place in the run (the rail); an off-run screen stands at the
 * place of the screen it steps back to.
 */
export function placed(screens: readonly DayScreen[]): DayScreen[] {
  const run = screens.filter(({ steps }) => !steps).map(({ id }) => id);
  const place = (screen: DayScreen) => run.indexOf(screen.steps?.back ?? screen.id) + 1;
  return screens.map((screen) => ({
    ...screen,
    content: { ...screen.content, progress: { at: place(screen), of: run.length } },
  }));
}

function dayOf(variant: DayVariant, input: DayInput): DayScreen[] {
  const { civic, copy, words } = input;
  if (civic.open.length > 0) return COMPOSERS[variant](input);
  const notice: DayScreen = {
    id: 'notice',
    ballot: null,
    content: {
      header: joined(copy.kicker, civic.municipality),
      body: [civic.unavailable ? copy.unavailable : words.none(civic.municipality)],
    },
    opens: {},
  };
  return [notice, ...record(input, null)];
}
