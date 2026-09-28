/**
 * The civic votes section's compositions (docs/CIVIC_VOTES_SECTION.md §5).
 *
 * Each variant is a pure function: open ballots and a clock in, the blocks the
 * section prints out. Order comes from `rankByPressure`, from the deadline
 * (Closing Board - its stated order), or from the resident's own selection
 * (My Concerns). Nothing here can see a tally: `CivicBallot` carries none.
 */

import type { CivicCategory } from '@sync/shared';
import { isOpenAt, type CivicBallot } from './ballot';
import { CIVIC_VOTES, FRONT } from './params';
import { hoursLeft, rankByPressure } from './pressure';

export const VOTE_VARIANTS = [
  'next',
  'closing',
  'there-here',
  'concerns',
  'headline',
  'agenda',
  'record',
  'duel',
  'since',
  'noticeboard',
] as const;
export type VoteVariant = (typeof VOTE_VARIANTS)[number];

export const isVoteVariant = (value: string): value is VoteVariant =>
  (VOTE_VARIANTS as readonly string[]).includes(value);

/** Open ballots, most pressing first; ties fall back to desk order. */
export function rankBallots(ballots: readonly CivicBallot[], now: number): CivicBallot[] {
  const open = ballots.filter((ballot) => isOpenAt(ballot, now));
  const byId = new Map(open.map((ballot) => [ballot.vote.id, ballot]));
  return rankByPressure(
    open.map((ballot) => ballot.vote),
    now
  ).flatMap(({ vote }) => byId.get(vote.id) ?? []);
}

/** Next Question: one day's queue, in running order. */
export const composeQueue = (ballots: readonly CivicBallot[], now: number) => {
  const ranked = rankBallots(ballots, now);
  return { queue: ranked.slice(0, CIVIC_VOTES.queueLength), total: ranked.length };
};

export type Horizon = 'today' | 'week' | 'later';

export interface BoardGroup {
  readonly horizon: Horizon;
  readonly rows: readonly CivicBallot[];
  /** Topics in this horizon beyond the printed rows. */
  readonly more: number;
}

const HORIZONS: readonly Horizon[] = ['today', 'week', 'later'];

const horizonOf = (hours: number): Horizon => {
  const index = FRONT.columnHorizonsHours.findIndex((limit) => hours <= limit);
  return HORIZONS[index === -1 ? HORIZONS.length - 1 : index] ?? 'later';
};

const byDeadline = (a: CivicBallot, b: CivicBallot) =>
  Date.parse(a.vote.endDate) - Date.parse(b.vote.endDate) || a.vote.id.localeCompare(b.vote.id);

/**
 * Next Question: after an answer, the next question still unanswered after
 * `from` in the queue; -1 when the rest are answered. Never wraps back.
 */
export function nextUnanswered(
  queue: readonly CivicBallot[],
  from: number,
  answered: { has: (voteId: string) => boolean }
): number {
  return queue.findIndex((ballot, at) => at > from && !answered.has(ballot.vote.id));
}

export interface Duel {
  /** The pair on screen: two topics, one when a single one is left in the pass, none when the pass is through. */
  readonly pair: readonly CivicBallot[];
  /** Open topics not yet answered, set-aside ones included. */
  readonly left: number;
}

/**
 * This or That: the next pair to choose between - the two most pressing open
 * topics the resident has neither answered nor set aside in this pass. A pass
 * ends when every open topic has been seen; set-aside topics wait for the
 * next pass, so nothing is lost and "neither" never loops. The pair
 * alternates sides by round, so the more pressing topic does not always hold
 * the first place a reader looks.
 */
export function composeDuel(
  ranked: readonly CivicBallot[],
  answered: { has: (voteId: string) => boolean },
  setAside: ReadonlySet<string>,
  round: number
): Duel {
  const open = ranked.filter((ballot) => !answered.has(ballot.vote.id));
  const pair = open.filter((ballot) => !setAside.has(ballot.vote.id)).slice(0, 2);
  return { pair: round % 2 === 0 ? pair : [...pair].reverse(), left: open.length };
}

/** Closing Board: by deadline (the board's stated order), grouped by horizon. */
export function composeBoard(ballots: readonly CivicBallot[], now: number): BoardGroup[] {
  const open = ballots.filter((ballot) => isOpenAt(ballot, now)).sort(byDeadline);
  return HORIZONS.map((horizon) => {
    const members = open.filter(
      (ballot) => horizonOf(hoursLeft(ballot.vote.endDate, now) ?? Infinity) === horizon
    );
    return {
      horizon,
      rows: members.slice(0, CIVIC_VOTES.boardRows),
      more: Math.max(0, members.length - CIVIC_VOTES.boardRows),
    };
  }).filter((group) => group.rows.length > 0);
}

/** There / Here: the most pressing topics, source activity beside answers here. */
export const composePairs = (ballots: readonly CivicBallot[], now: number) =>
  rankBallots(ballots, now).slice(0, CIVIC_VOTES.pairs);

export interface Concern {
  readonly category: CivicCategory;
  readonly open: number;
}

/** My Concerns: the categories this town has open topics in, most topics first. */
export function concernsOf(ballots: readonly CivicBallot[], now: number): Concern[] {
  const counts = new Map<CivicCategory, number>();
  for (const ballot of ballots) {
    const category = ballot.vote.category;
    if (category && isOpenAt(ballot, now)) counts.set(category, (counts.get(category) ?? 0) + 1);
  }
  return [...counts]
    .map(([category, open]) => ({ category, open }))
    .sort((a, b) => b.open - a.open || a.category.localeCompare(b.category));
}

/** My Concerns: the resident's docket - their categories (all when none), by pressure. */
export function composeDocket(
  ballots: readonly CivicBallot[],
  selected: readonly CivicCategory[],
  now: number
): CivicBallot[] {
  const wanted = new Set(selected);
  return rankBallots(ballots, now)
    .filter(
      (ballot) => wanted.size === 0 || (ballot.vote.category && wanted.has(ballot.vote.category))
    )
    .slice(0, CIVIC_VOTES.docket);
}

const normalise = (text: string) =>
  text.normalize('NFKC').replace(/[֑-ׇ]/g, '').toLocaleLowerCase('he').trim();

/** Scout: open topics whose title or summary holds every word of the query, by pressure. */
export function searchBallots(
  ballots: readonly CivicBallot[],
  query: string,
  now: number
): CivicBallot[] {
  const words = normalise(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  return rankBallots(ballots, now)
    .filter((ballot) => {
      const text = normalise(`${ballot.vote.title} ${ballot.summary ?? ''}`);
      return words.every((word) => text.includes(word));
    })
    .slice(0, CIVIC_VOTES.searchResults);
}

export interface HeadlineFront {
  readonly lead: readonly CivicBallot[];
  readonly features: readonly CivicBallot[];
  readonly briefs: readonly CivicBallot[];
  readonly more: number;
}

/** Headline Ballot: the broadsheet tiers over the running order. */
export function composeHeadlines(ballots: readonly CivicBallot[], now: number): HeadlineFront {
  const ranked = rankBallots(ballots, now);
  const { leads, features, briefs } = CIVIC_VOTES.headline;
  const f = leads + features;
  return {
    lead: ranked.slice(0, leads),
    features: ranked.slice(leads, f),
    briefs: ranked.slice(f, f + briefs),
    more: Math.max(0, ranked.length - f - briefs),
  };
}

export interface AgendaChapter {
  /** 1-based chapter number, as printed ("סעיף 3.2"). */
  readonly number: number;
  readonly category: CivicCategory | null;
  readonly items: readonly CivicBallot[];
  /** Topics in this chapter beyond the printed items. */
  readonly more: number;
}

/**
 * Residents' Agenda: the open topics as numbered chapters - one per category,
 * the chapters with the most open topics first (a structural count), items in
 * running order inside each. Unclassified topics close the agenda.
 */
export function composeAgenda(ballots: readonly CivicBallot[], now: number): AgendaChapter[] {
  const groups = new Map<CivicCategory | null, CivicBallot[]>();
  for (const ballot of rankBallots(ballots, now)) {
    const key = ballot.vote.category;
    groups.set(key, [...(groups.get(key) ?? []), ballot]);
  }
  const { chapters, items } = CIVIC_VOTES.agenda;
  return [...groups]
    .sort(
      ([a, left], [b, right]) =>
        Number(a === null) - Number(b === null) ||
        right.length - left.length ||
        (a ?? '').localeCompare(b ?? '')
    )
    .slice(0, chapters)
    .map(([category, members], index) => ({
      number: index + 1,
      category,
      items: members.slice(0, items),
      more: Math.max(0, members.length - items),
    }));
}
