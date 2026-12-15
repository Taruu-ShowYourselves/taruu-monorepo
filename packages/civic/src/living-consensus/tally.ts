/**
 * The live tally (docs/LIVE_TALLY.md §2, §3): an open ballot's answer as it
 * stands, printed as one stacked bar of every option in authoring order, and
 * what the realtime stream may do to it. Pure: no React, no DOM, no clock.
 *
 * Neutral by construction: an option's place comes from authoring order only,
 * a share is a count over the total, and nothing here knows which option
 * leads. The field stays ballot-blind (`live.ts` drops every count); this is
 * the one boundary that keeps them, for the surfaces that print the split.
 */

import { byAuthoring } from './ballot';
import type { RealtimeChange } from './live';

/** One option as a read or the stream carries it. */
export interface TallyOption {
  readonly id: string;
  readonly label: string;
  readonly createdAt: string;
  readonly votes: number;
}

export interface TallySegment {
  readonly id: string;
  readonly label: string;
  readonly votes: number;
  /** Its share of the answers, 0-1; 0 for every option while there are none. */
  readonly share: number;
  /** Whole percents summing to 100 over the options; 0 while there are none. */
  readonly percent: number;
  /** Its place in authoring order: what picks its texture, never its count. */
  readonly position: number;
}

export interface Tally {
  /** Answers counted; 0 prints as no split, never as an even one. */
  readonly total: number;
  readonly segments: readonly TallySegment[];
}

const sum = (counts: readonly number[]): number =>
  counts.reduce((total, count) => total + count, 0);

/** Each count's share of their sum, 0-1; all 0 when the sum is 0. */
export const sharesOfCounts = (counts: readonly number[]): number[] => {
  const total = sum(counts);
  return counts.map((count) => (total > 0 ? count / total : 0));
};

/**
 * Whole parts of `whole` in proportion to the counts, summing to exactly
 * `whole` (largest remainder, Hare): each takes its floor, and the parts left
 * go to the largest remainders, a tie to the earlier position. The rule a
 * percent and a chamber's seats are both cut by (`chamber.ts`). All 0 when
 * the counts sum to 0.
 */
export const wholePartsOf = (counts: readonly number[], whole: number): number[] => {
  const total = sum(counts);
  if (total === 0) return counts.map(() => 0);
  const exact = counts.map((count) => (count * whole) / total);
  const floors = exact.map(Math.floor);
  const left = whole - sum(floors);
  const byRemainder = exact
    .map((value, position) => ({ position, remainder: value - Math.floor(value) }))
    .sort((a, b) => b.remainder - a.remainder || a.position - b.position);
  const raised = new Set(byRemainder.slice(0, left).map(({ position }) => position));
  return floors.map((floor, position) => (raised.has(position) ? floor + 1 : floor));
};

/**
 * Whole percents of the counts that sum to exactly 100. Rounding each share
 * on its own can print 99 or 101. All 0 when the sum is 0.
 */
export const wholePercentsOf = (counts: readonly number[]): number[] => wholePartsOf(counts, 100);

/**
 * The bar: every option in authoring order, each at the larger of the read's
 * count and the stream's (a counter only rises while its vote is open).
 */
export function tallyOf(
  options: readonly TallyOption[],
  live: ReadonlyMap<string, number> = new Map()
): Tally {
  const ordered = [...options].sort(byAuthoring);
  const counts = ordered.map((option) => Math.max(option.votes, live.get(option.id) ?? 0));
  const shares = sharesOfCounts(counts);
  const percents = wholePercentsOf(counts);
  return {
    total: sum(counts),
    segments: ordered.map((option, position) => ({
      id: option.id,
      label: option.label,
      votes: counts[position] ?? 0,
      share: shares[position] ?? 0,
      percent: percents[position] ?? 0,
      position,
    })),
  };
}

/**
 * Counts reconciled: per option, the larger of what is held and what came
 * in. A snapshot read after the subscription opened and the changes that
 * landed around it agree this way in any order (docs/LIVE_TALLY.md §3.1).
 */
export function reconcileCounts(
  held: ReadonlyMap<string, number>,
  incoming: Iterable<readonly [string, number]>
): Map<string, number> {
  const next = new Map(held);
  for (const [optionId, votes] of incoming) {
    next.set(optionId, Math.max(next.get(optionId) ?? 0, votes));
  }
  return next;
}

export type TallyChange =
  /** An option's counter moved: a ballot landed. */
  | {
      readonly kind: 'count';
      readonly voteId: string;
      readonly optionId: string;
      readonly votes: number;
    }
  /** An option was added: the vote's membership changed, and it is re-read. */
  | { readonly kind: 'membership'; readonly voteId: string };

/** A `vote_options` change as the tally reads it; anything else is dropped. */
export function toTallyChange(change: RealtimeChange): TallyChange | null {
  const row = change.new;
  if (typeof row !== 'object' || row === null) return null;
  const {
    id,
    vote_id: voteId,
    votes,
  } = row as { id?: unknown; vote_id?: unknown; votes?: unknown };
  if (typeof voteId !== 'string' || voteId.length === 0) return null;
  if (change.eventType === 'INSERT') return { kind: 'membership', voteId };
  if (change.eventType !== 'UPDATE') return null;
  if (typeof id !== 'string' || typeof votes !== 'number' || !Number.isFinite(votes)) return null;
  return { kind: 'count', voteId, optionId: id, votes };
}
