/**
 * Since You Were Here (V9, docs/CIVIC_VOTES_SECTION.md §5): what changed in a
 * town between the resident's last visit and the data now on screen.
 *
 * The last visit is a mark - the time of the data the resident was last shown -
 * kept in the browser. Everything here is pure: the mark, the data's cutoff
 * and the ballots come in; the window and the digest go out. Open topics are
 * ordered by when they opened (the variant's documented exception); closures
 * by when they closed (the closed-ballot exception). Nothing reads a tally of
 * an open ballot.
 */

import { isOpenAt, type CivicBallot } from './ballot';
import { byClosing, isUnanswered, type ClosedBallot } from './closed';
import { CIVIC_VOTES } from './params';

const DAY_MS = 86_400_000;

/**
 * The window the digest covers, ending at the data's cutoff:
 * - `visit`: since the last visit's mark;
 * - `clamped`: the mark is older than the closures read, so the read's window;
 * - `first`: no mark (a first visit, or storage unavailable) - the last week.
 */
export type SinceWindow =
  | { readonly kind: 'visit'; readonly since: number }
  | { readonly kind: 'clamped' | 'first'; readonly since: number; readonly days: number };

/** A stored mark, if it is a time the resident could have been shown: finite, not after `cutoff`. */
export function parseMark(raw: string | null, cutoff: number): number | null {
  if (raw === null || raw.trim() === '') return null;
  const mark = Number(raw);
  return Number.isFinite(mark) && mark > 0 && mark <= cutoff ? mark : null;
}

export function windowOf(mark: number | null, cutoff: number): SinceWindow {
  if (mark === null) {
    const days = CIVIC_VOTES.since.firstVisitDays;
    return { kind: 'first', since: cutoff - days * DAY_MS, days };
  }
  const days = CIVIC_VOTES.record.windowDays;
  const floor = cutoff - days * DAY_MS;
  return mark < floor ? { kind: 'clamped', since: floor, days } : { kind: 'visit', since: mark };
}

export interface SinceDigest {
  /** Topics that opened in the window - those still open and those already closed. */
  readonly opened: number;
  /** Topics that closed in the window. */
  readonly closed: number;
  /** Of those, closed with no answer at all. */
  readonly unanswered: number;
  /** The most recently opened topics still open, newest first. */
  readonly fresh: readonly CivicBallot[];
  /** The most recent closures in the window. */
  readonly closures: readonly ClosedBallot[];
  /** Every topic open now, whenever it opened. */
  readonly stillOpen: number;
}

/** In the window: at or after its start (a missed boundary repeats news, never skips it). */
const within = (iso: string | null, since: number): boolean => {
  const at = iso === null ? Number.NaN : Date.parse(iso);
  return Number.isFinite(at) && at >= since;
};

/** Code-unit order: the same tie-break everywhere, blind to locale collation. */
const byId = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

const byOpening = (a: CivicBallot, b: CivicBallot): number =>
  Date.parse(b.openedAt ?? '') - Date.parse(a.openedAt ?? '') || byId(a.vote.id, b.vote.id);

/**
 * The digest for one window. `closed` is the town's closures over the record
 * window, which always covers the digest's window (`windowOf` clamps to it).
 * A topic whose opening the ledger never recorded is not counted as new.
 */
export function composeSince(
  open: readonly CivicBallot[],
  closed: readonly ClosedBallot[],
  window: SinceWindow,
  now: number
): SinceDigest {
  // Counted as the data was read: a topic whose deadline passes while it is on
  // screen still opened in the window. Offered only while it is still open.
  const opened = open.filter((ballot) => within(ballot.openedAt, window.since));
  const live = open.filter((ballot) => isOpenAt(ballot, now));
  const fresh = live.filter((ballot) => within(ballot.openedAt, window.since)).sort(byOpening);
  const closures = closed.filter((ballot) => within(ballot.closedAt, window.since)).sort(byClosing);
  const openedAndClosed = closures.filter((ballot) => within(ballot.openedAt, window.since));
  const preview = CIVIC_VOTES.since.preview;
  return {
    opened: opened.length + openedAndClosed.length,
    closed: closures.length,
    unanswered: closures.filter(isUnanswered).length,
    fresh: fresh.slice(0, preview),
    closures: closures.slice(0, preview),
    stillOpen: live.length,
  };
}
