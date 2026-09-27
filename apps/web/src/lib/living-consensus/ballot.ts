/**
 * A topic as the civic votes section prints it (docs/CIVIC_VOTES_SECTION.md §4).
 *
 * `SceneVote` stays ballot-blind for the canvas; a `CivicBallot` adds what a
 * resident needs to answer in place - the summary and the options - and the
 * source activity as the separate, labelled counts they are. Option tallies
 * never cross this boundary, and options arrive in a tally-independent order.
 */

import { DEFAULT_BALLOT_OPTIONS } from '@sync/shared';
import type { SceneVote } from './domain';

export interface BallotOption {
  readonly id: string;
  readonly label: string;
}

/** Interactions on the topic's source post. Interactions, not people. */
export interface SourceActivity {
  readonly comments: number;
  readonly reactions: number;
  readonly posts: number;
  readonly url: string | null;
  /** When these counts were read from the source (ISO). */
  readonly observedAt: string;
}

export interface CivicBallot {
  readonly vote: SceneVote;
  /** When the topic became open (ISO); null when the ledger has no record of it. */
  readonly openedAt: string | null;
  readonly summary: string | null;
  readonly options: readonly BallotOption[];
  readonly source: SourceActivity | null;
}

interface OrderableOption {
  readonly id: string;
  readonly label: string;
  readonly createdAt: string;
}

/** An option's place in the authoring table; unknown labels after all known ones. */
const authoredAt = (label: string): number => {
  const index = (DEFAULT_BALLOT_OPTIONS as readonly string[]).indexOf(label.trim());
  return index === -1 ? DEFAULT_BALLOT_OPTIONS.length : index;
};

/**
 * Options in the order they were authored - the ingest's own option table
 * first, then creation time, then id - so every topic reads the same way and
 * no position can say which option leads.
 */
export const byAuthoring = (a: OrderableOption, b: OrderableOption): number =>
  authoredAt(a.label) - authoredAt(b.label) ||
  a.createdAt.localeCompare(b.createdAt) ||
  a.id.localeCompare(b.id);

/** Still open at `now` - a topic whose deadline passed is never offered. */
export const isOpenAt = (ballot: CivicBallot, now: number): boolean => {
  const closesAt = Date.parse(ballot.vote.endDate);
  return Number.isFinite(closesAt) && closesAt > now;
};
