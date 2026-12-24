/**
 * The records the home's claims draw (docs/HOME_VOTE_DESK.md "The claims"):
 * the listening ledger, the ballot field and the score's arithmetic. Pure:
 * each takes what its read returned and gives the picture its numbers.
 */

import { CIVIC_CATEGORIES, isCivicCategory, KNESSET_SCOPE, type CivicCategory } from '@sync/shared';

/* ---- we listen ----------------------------------------------------------- */

/** One heard topic as the ledger counts it: where, when, what about. */
export interface HeardLedgerRow {
  /** The town as the site names it; null where the site cannot name it. */
  readonly town: string | null;
  /** When it was heard (ISO). */
  readonly heardAt: string;
  readonly category: string | null;
}

export interface Tally<K> {
  readonly key: K;
  readonly count: number;
}

/** One day of the listening line: its ISO date and the topics heard on it. */
export interface HeardDay {
  readonly day: string;
  readonly count: number;
}

/** A town heard in: how many topics, and what was heard there most. */
export interface TownTally extends Tally<string> {
  /** The category heard most in the town; a tie goes to the taxonomy's order (`CIVIC_CATEGORIES`). */
  readonly leading: Tally<CivicCategory>;
}

export interface HeardLedger {
  /** Every topic heard, named town or not. */
  readonly total: number;
  /** The towns heard in, the most first, a tie in the town's name order; a topic the site cannot name is left out. */
  readonly towns: readonly TownTally[];
  /** What was heard, by category, the most first, a tie in the taxonomy's order; an unknown category counts as other. */
  readonly categories: readonly Tally<CivicCategory>[];
  /** Every day from the first heard to `today`, an empty day included, at most `HEARD_LINE_DAYS` of them. */
  readonly days: readonly HeardDay[];
}

/**
 * The longest the listening line runs, in days: a leap year's. The line keeps every day it
 * draws (docs/HOME_VOTE_DESK.md "The claims", C3), so its length is bounded here, not by
 * the oldest row: a topic heard earlier still counts in every total, only its day is off
 * the line, and a stray ancient timestamp cannot draw decades of empty days.
 */
export const HEARD_LINE_DAYS = 366;

const DAY_MS = 86_400_000;

const dayOf = (iso: string): string => iso.slice(0, 10);

/** An ISO date as whole days since the epoch; NaN for a malformed one. */
const epochDayOf = (day: string): number => Date.parse(`${day}T00:00:00Z`) / DAY_MS;

const dayAt = (epochDay: number): string => dayOf(new Date(epochDay * DAY_MS).toISOString());

/** Most first; a tie goes to `tieBreak`, so the order never rests on the rows' order. */
const ranked = <K>(counts: ReadonlyMap<K, number>, tieBreak: (a: K, b: K) => number): Tally<K>[] =>
  [...counts]
    .map(([key, count]) => ({ key, count }))
    .sort((a, b) => b.count - a.count || tieBreak(a.key, b.key));

/** The taxonomy's order (`CIVIC_CATEGORIES`). */
const byTaxonomy = (a: CivicCategory, b: CivicCategory): number =>
  CIVIC_CATEGORIES.indexOf(a) - CIVIC_CATEGORIES.indexOf(b);

/** A town's name order, as Hebrew collates it: the towns are named in Hebrew. */
const byTownName = new Intl.Collator('he').compare;

const bump = <K>(counts: Map<K, number>, key: K): Map<K, number> =>
  counts.set(key, (counts.get(key) ?? 0) + 1);

/**
 * The days from `from` to `to` (ISO dates, inclusive), each with its count or none: at most
 * the `HEARD_LINE_DAYS` ending on `to`, and none when either end is malformed.
 */
export const heardDays = (
  counts: ReadonlyMap<string, number>,
  from: string,
  to: string
): HeardDay[] => {
  const end = epochDayOf(to);
  const start = Math.max(epochDayOf(from), end - (HEARD_LINE_DAYS - 1));
  const length = Number.isFinite(start) && end >= start ? end - start + 1 : 0;
  return Array.from({ length }, (_, offset) => {
    const day = dayAt(start + offset);
    return { day, count: counts.get(day) ?? 0 };
  });
};

const categoryOf = (raw: string | null): CivicCategory =>
  raw !== null && isCivicCategory(raw) ? raw : 'other';

/** The category heard most, the taxonomy's order breaking a tie. */
const leadingOf = (counts: ReadonlyMap<CivicCategory, number>): Tally<CivicCategory> =>
  ranked(counts, byTaxonomy).at(0) ?? { key: 'other', count: 0 };

/** The listening ledger from every heard topic, its line running to `today` (an ISO date). */
export const tallyHeard = (rows: readonly HeardLedgerRow[], today: string): HeardLedger => {
  const towns = new Map<string, number>();
  const townCategories = new Map<string, Map<CivicCategory, number>>();
  const categories = new Map<CivicCategory, number>();
  const days = new Map<string, number>();
  for (const row of rows) {
    const category = categoryOf(row.category);
    if (row.town !== null) {
      bump(towns, row.town);
      townCategories.set(
        row.town,
        bump(townCategories.get(row.town) ?? new Map<CivicCategory, number>(), category)
      );
    }
    bump(categories, category);
    bump(days, dayOf(row.heardAt));
  }
  const first = [...days.keys()]
    .filter((day) => Number.isFinite(epochDayOf(day)))
    .sort()
    .at(0);
  return {
    total: rows.length,
    towns: ranked(towns, byTownName).map((t) => ({
      ...t,
      leading: leadingOf(townCategories.get(t.key) ?? new Map<CivicCategory, number>()),
    })),
    categories: ranked(categories, byTaxonomy),
    days: first === undefined ? [] : heardDays(days, first, today < first ? first : today),
  };
};

/* ---- the civic majority -------------------------------------------------- */

/** One open ballot as the field draws it. */
export interface FieldBallot {
  readonly id: string;
  /** The votes cast on it. */
  readonly cast: number;
  /** How far it is to the mandate's floor, 0 to 1. */
  readonly fill: number;
  /** At or past the floor: its majority enters the mandate when it closes. */
  readonly carried: boolean;
}

export interface BallotField {
  /** Every open ballot, the most votes first, then in the read's order. */
  readonly ballots: readonly FieldBallot[];
  readonly knesset: number;
  readonly local: number;
  /** Every vote cast on them. */
  readonly cast: number;
  readonly carried: number;
}

/** An open ballot as the field reads it: its id, its scope, the votes on each option. */
export interface FieldInput {
  readonly id: string;
  readonly municipality: string;
  readonly votes: readonly number[];
}

/** The ballot field from the open ballots, against the mandate's floor (`MANDATE_MIN_BALLOTS`). */
export const ballotField = (open: readonly FieldInput[], floor: number): BallotField => {
  const ballots = open
    .map((ballot) => {
      const cast = ballot.votes.reduce((sum, votes) => sum + Math.max(0, votes), 0);
      return { id: ballot.id, cast, fill: Math.min(1, cast / floor), carried: cast >= floor };
    })
    .sort((a, b) => b.cast - a.cast);
  const knesset = open.filter((ballot) => ballot.municipality === KNESSET_SCOPE).length;
  return {
    ballots,
    knesset,
    local: open.length - knesset,
    cast: ballots.reduce((sum, ballot) => sum + ballot.cast, 0),
    carried: ballots.filter((ballot) => ballot.carried).length,
  };
};

/* ---- the score ------------------------------------------------------------ */

/** The house's figures the arithmetic reads (`government_civic_stats`). */
export interface ScoreInput {
  readonly matchedItems: number;
  readonly agreedItems: number;
  readonly representationScore: number | null;
}

export interface ScoreArithmetic {
  /** Items where the Knesset voted as the public did. */
  readonly agreed: number | null;
  /** Items both the public and the Knesset decided. */
  readonly matched: number | null;
  /** The representation score the two give, -100 to 100; null while nothing is matched. */
  readonly representation: number | null;
}

/**
 * The representation score as it is computed (`government_civic_stats`):
 * agreed over matched, read back from the house; unmeasured while the house
 * has no reading or no matched item.
 */
export const scoreArithmetic = (stats: ScoreInput | null): ScoreArithmetic =>
  stats === null
    ? { agreed: null, matched: null, representation: null }
    : {
        agreed: stats.agreedItems,
        matched: stats.matchedItems,
        representation: stats.matchedItems === 0 ? null : stats.representationScore,
      };
