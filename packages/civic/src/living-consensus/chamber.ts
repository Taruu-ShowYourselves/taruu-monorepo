/**
 * The chamber a ballot is decided in, and the public's answer seated in it
 * (docs/HOME_VOTE_DESK.md §4): the Knesset's 120, a council of the size its
 * source supplies, or - when no chamber is known - the public counted per
 * hundred voters. Pure: no React, no DOM, no clock.
 *
 * The seats are cut by the same largest-remainder rule a percent is
 * (`wholePartsOf`), so a chamber always seats exactly its size and a larger
 * count never takes fewer seats. The hemicycle is derived from the seat
 * count alone: its rows, the seats per row and the dot's size all follow
 * from it, so a 9-seat council and the Knesset are the same drawing.
 */
import { KNESSET_SCOPE, KNESSET_SEATS } from '@sync/shared';
import { wholePartsOf, type Tally } from './tally';

export type ChamberKind = 'knesset' | 'council' | 'hundred';

export interface Chamber {
  readonly kind: ChamberKind;
  readonly seats: number;
}

/** A hundred: the chamber when none is known, so the drawing reads as "of every 100". */
const PER_HUNDRED = 100;

/**
 * The chamber a ballot is decided in. `councilSeats` comes from the ballot's
 * source; a municipal ballot without one is counted per hundred voters.
 */
export function chamberOf(place: string, councilSeats?: number): Chamber {
  if (place === KNESSET_SCOPE) return { kind: 'knesset', seats: KNESSET_SEATS };
  if (councilSeats !== undefined && Number.isInteger(councilSeats) && councilSeats > 0) {
    return { kind: 'council', seats: councilSeats };
  }
  return { kind: 'hundred', seats: PER_HUNDRED };
}

/** The tally's answers seated in the chamber, per option in authoring order. */
export const apportion = (tally: Tally, chamber: Chamber): number[] =>
  wholePartsOf(
    tally.segments.map((segment) => segment.votes),
    chamber.seats
  );

/* ---- the hemicycle ------------------------------------------------------- */

/**
 * The drawing's proportions: the empty well's radius as a share of the
 * outer one, and how much of a seat's pitch its dot fills.
 */
export const HEMICYCLE = {
  well: 0.38,
  fill: 0.84,
} as const;

export interface Seat {
  /** Centre in the unit half-annulus: x in [-1, 1] (start side positive), y in [0, 1] up. */
  readonly x: number;
  readonly y: number;
  /** 0 innermost. */
  readonly row: number;
  /** Radians from the start side (0) round to the end side (pi). */
  readonly angle: number;
}

export interface Hemicycle {
  readonly rows: number;
  /** The dot's radius in the same unit as the seats' centres. */
  readonly dot: number;
  /** Seats ordered by angle from the start side, so consecutive seats form wedges. */
  readonly seats: readonly Seat[];
}

/**
 * Rows for `seats` so a seat's pitch along its arc matches the pitch between
 * rows: the half-annulus's area over the square of the row pitch.
 */
const rowsFor = (seats: number): number => {
  const depth = 1 - HEMICYCLE.well;
  const area = (Math.PI / 2) * (1 - HEMICYCLE.well ** 2);
  return Math.max(1, Math.round(depth * Math.sqrt(seats / area)));
};

/** The seats of a chamber of `count`, laid out on a half-annulus. */
export function hemicycle(count: number): Hemicycle {
  if (!Number.isInteger(count) || count <= 0) return { rows: 0, dot: 0, seats: [] };
  const rows = rowsFor(count);
  const pitch = (1 - HEMICYCLE.well) / rows;
  const radii = Array.from({ length: rows }, (_, row) => HEMICYCLE.well + pitch * (row + 0.5));
  const perRow = wholePartsOf(radii, count);
  const seats = radii
    .flatMap((radius, row) =>
      Array.from({ length: perRow[row] ?? 0 }, (_, at): Seat => {
        const angle = (Math.PI * (at + 0.5)) / (perRow[row] ?? 1);
        return { x: radius * Math.cos(angle), y: radius * Math.sin(angle), row, angle };
      })
    )
    .sort((a, b) => a.angle - b.angle || a.row - b.row);
  const arcPitch = Math.min(
    ...radii.map((radius, row) => (Math.PI * radius) / Math.max(1, perRow[row] ?? 1))
  );
  return { rows, dot: (Math.min(pitch, arcPitch) * HEMICYCLE.fill) / 2, seats };
}

/**
 * Which option each seat holds, in seat order: the apportioned blocks laid
 * from the start side in the order given (`order` holds option positions).
 */
export function seatOwners(seats: readonly number[], order: readonly number[]): number[] {
  return order.flatMap((position) => Array.from({ length: seats[position] ?? 0 }, () => position));
}
