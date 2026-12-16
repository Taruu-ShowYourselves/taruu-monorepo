/**
 * The hero's ballots (docs/HOME_VOTE_DESK.md §2 Hero): each scope's leading
 * open ballot (`leadingByScope`, the most voters), its tally as it stands,
 * and the public's answer seated in its chamber. Pure: the tallies come
 * from the caller, so the demo's clock and the record's live counts go
 * through one rule.
 */
import { apportion, seatOwners, type Chamber } from '@sync/civic/living-consensus/chamber';
import type { Tally } from '@sync/civic/living-consensus/tally';
import { leadingByScope, type DeskBallot } from '@/lib/vote-desk';
import { printOrderOf, toneOf, type OptionTone } from './tones';

export interface Seating {
  /** Seats per option, in authoring order, summing to the chamber's size. */
  readonly seats: readonly number[];
  /** Each seat's tone in seat order: the options' blocks in print order. */
  readonly tones: readonly OptionTone[];
}

/** The public's answer seated in the chamber, laid as the desk lays it. */
export const seatingOf = (tally: Tally, chamber: Chamber): Seating => {
  const seats = apportion(tally, chamber);
  return { seats, tones: seatOwners(seats, printOrderOf(tally.segments.length)).map(toneOf) };
};

export interface Leading {
  readonly ballot: DeskBallot;
  readonly tally: Tally;
  readonly seating: Seating;
}

/** Each scope's leading ballot, Knesset first, tallied by `tallyFor` and seated. */
export const leadingBallots = (
  ballots: readonly DeskBallot[],
  tallyFor: (ballot: DeskBallot) => Tally
): Leading[] =>
  leadingByScope(
    ballots.map((ballot) => ({ ballot, tally: tallyFor(ballot) })),
    ({ ballot }) => ballot.scope,
    ({ tally }) => tally.total
  ).map(({ ballot, tally }) => ({ ballot, tally, seating: seatingOf(tally, ballot.chamber) }));
