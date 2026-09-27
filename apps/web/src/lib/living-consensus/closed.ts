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

/** Nobody answered: no participant and no counted option. */
export const isUnanswered = (ballot: ClosedBallot): boolean =>
  ballot.participants === 0 && ballot.results.every((result) => result.votes === 0);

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
