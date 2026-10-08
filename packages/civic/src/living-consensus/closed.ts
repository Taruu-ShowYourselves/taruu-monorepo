/**
 * The record of closed ballots (docs/CIVIC_VOTES_SECTION.md §3, the closed-
 * ballot exception; V7). Once a ballot closes, its final counts are the
 * record a resident scouts: they print in authoring order, one ink, no
 * winner - and a ballot nobody answered says so.
 */

import type { CivicCategory } from '@sync/shared';
import { CIVIC_VOTES } from './params';

export interface ClosedResult {
  readonly id: string;
  readonly label: string;
  readonly votes: number;
}

export interface ClosedBallot {
  readonly id: string;
  readonly title: string;
  /** A town's ledger key, or the Knesset scope. */
  readonly scope: string;
  readonly category: CivicCategory | null;
  /** When the topic became open (ISO); null when the ledger has no record of it. */
  readonly openedAt: string | null;
  readonly closedAt: string;
  readonly participants: number;
  /** Final counts, authoring order - never sorted by result. */
  readonly results: readonly ClosedResult[];
}

export interface ClosedRecord {
  /** Ballots closed in the window. */
  readonly closed: number;
  /** Of those, closed with no answer at all. */
  readonly unanswered: number;
  /** The most recent closures, most recent first. */
  readonly recent: readonly ClosedBallot[];
}

/** Nobody answered: no participant and no counted option. One rule for every reader. */
const noAnswer = (participants: number, tallies: readonly number[]): boolean =>
  participants === 0 && tallies.every((count) => count === 0);

/** Nobody answered: no participant and no counted option. */
export const isUnanswered = (ballot: ClosedBallot): boolean =>
  noAnswer(
    ballot.participants,
    ballot.results.map((result) => result.votes)
  );

/**
 * Where a vote stands on the public record (docs/SITE_BENTO_LIVE.md §2).
 * `counting` covers a ballot past its close that the lifecycle sweep has
 * not moved yet and one being resolved. `decided` needs a finished
 * resolution and one leader; equal leaders are `tied`; a closed ballot
 * with answers but no finished resolution is `tallied`. Participation
 * alone never makes a ballot decided.
 */
export type RecordState = 'open' | 'counting' | 'decided' | 'tied' | 'tallied' | 'unanswered';

/** The facts the record state reads off one vote row. */
export interface RecordFacts {
  /** `votes.status`. */
  readonly status: string;
  /** `votes.end_date` (ISO); null when the row has none. */
  readonly endsAt: string | null;
  readonly participants: number;
  /** Each option's count, authoring order. */
  readonly tallies: readonly number[];
  /** `votes.resolution_status`: a process state, not an outcome. */
  readonly resolution: string | null;
}

/** The statuses of a vote that has closed: the ledger's count and every closed list read these. */
export const CLOSED_STATUSES = ['ended', 'resolving', 'resolved'] as const;

/** The statuses the public record carries; the review states are not on it. */
const ON_RECORD = new Set<string>(['active', ...CLOSED_STATUSES, 'failed']);

/** Two or more options share the highest non-zero count. */
const isTie = (tallies: readonly number[]): boolean => {
  const top = Math.max(0, ...tallies);
  return top > 0 && tallies.filter((count) => count === top).length > 1;
};

/** A vote's state on the record at `now` (epoch ms), or null when it is not on the public record. */
export function recordStateOf(vote: RecordFacts, now: number): RecordState | null {
  if (!ON_RECORD.has(vote.status)) return null;
  if (vote.status === 'active') {
    return vote.endsAt !== null && Date.parse(vote.endsAt) <= now ? 'counting' : 'open';
  }
  if (noAnswer(vote.participants, vote.tallies)) return 'unanswered';
  if (
    vote.status === 'resolving' ||
    vote.resolution === 'pending' ||
    vote.resolution === 'resolving'
  ) {
    return 'counting';
  }
  if (isTie(vote.tallies)) return 'tied';
  return vote.status === 'resolved' || vote.resolution === 'resolved' ? 'decided' : 'tallied';
}

/** Most recent closure first; ties by id. */
export const byClosing = (a: ClosedBallot, b: ClosedBallot) =>
  Date.parse(b.closedAt) - Date.parse(a.closedAt) || a.id.localeCompare(b.id);

/** A scope's record over the read window: the counts, then the latest closures. */
export function composeRecord(ballots: readonly ClosedBallot[]): ClosedRecord {
  const ordered = [...ballots].sort(byClosing);
  return {
    closed: ordered.length,
    unanswered: ordered.filter(isUnanswered).length,
    recent: ordered.slice(0, CIVIC_VOTES.record.recent),
  };
}

/** Each result's share of the counted answers, 0-1; all 0 when none were counted. */
export function sharesOf(ballot: ClosedBallot): number[] {
  const total = ballot.results.reduce((sum, result) => sum + result.votes, 0);
  return ballot.results.map((result) => (total > 0 ? result.votes / total : 0));
}
