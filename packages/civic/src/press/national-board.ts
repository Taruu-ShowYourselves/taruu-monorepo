/**
 * The national status board's town rail (docs/HOME_SHEETS.md §3.6), from
 * the ledger's towns. Pure. Each state's count of towns and the state the
 * rail opens on are the map's own rules (`legendOf`, `leadStateOf`), so the
 * board's order control and the map's legend cannot disagree.
 */
import type { LedgerTown } from '../living-consensus/ledger';
import {
  LEAD_STATES,
  leadStateOf,
  legendOf,
  MARK_STATES,
  type MarkLegend,
  type MarkState,
  type StateCounts,
} from './map-marks';

/** The rail's order control: how many towns hold each state, and the one it opens on. */
export interface TownOrder {
  readonly counts: MarkLegend;
  /** The state the most pressing town would lead with; heard while no town holds any. */
  readonly opening: MarkState;
}

/**
 * The anchor of the board's municipal half: where a link into the municipal
 * topics lands, on the page that prints the board.
 */
export const MUNICIPAL_ANCHOR = 'municipal-board';

export const townOrderOf = (towns: readonly LedgerTown[]): TownOrder => {
  const counts = legendOf(towns);
  return { counts, opening: leadStateOf(counts) ?? 'heard' };
};

/**
 * The towns most first in `state`, then by the other states in the order a
 * town leads with them, then by name.
 */
export const townsInOrder = (
  towns: readonly LedgerTown[],
  state: MarkState
): readonly LedgerTown[] => {
  const then = LEAD_STATES.filter((other) => other !== state);
  return [...towns].sort(
    (a, b) =>
      b[state] - a[state] ||
      then.reduce((by, other) => by || b[other] - a[other], 0) ||
      a.town.localeCompare(b.town)
  );
};

/** The most any one town holds in each state: the scale every card's meters share. */
export const mostOf = (towns: readonly LedgerTown[]): StateCounts =>
  Object.fromEntries(
    MARK_STATES.map((state) => [state, Math.max(0, ...towns.map((town) => town[state]))])
  ) as StateCounts;

/**
 * A meter's lit dots: a count as its share of the rail's most. None lights
 * nothing, and any count lights at least one, so a town that holds a topic
 * never reads as holding none.
 */
export const litDots = (count: number, most: number, dots: number): number =>
  count <= 0 || most <= 0 ? 0 : Math.min(dots, Math.max(1, Math.round((count / most) * dots)));
