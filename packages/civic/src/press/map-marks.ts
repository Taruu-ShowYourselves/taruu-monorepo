/**
 * The ledger's map (docs/SITE_BENTO_LIVE.md §4): every town the ledger
 * names, placed on the country with what it holds in each state - topics
 * heard, votes closed, votes open - over the map's window. Pure: the towns
 * and the projection in, the marks and the legend's counts out, so the
 * legend can never disagree with the marks it counts.
 */
import type { LedgerTown } from '../living-consensus/ledger';
import type { MapPoint } from './israel-map';
import type { MapPin } from './map-pins';

/** The states a town can show on the map, in the order the legend prints them. */
export const MARK_STATES = ['heard', 'closed', 'open'] as const;
export type MarkState = (typeof MARK_STATES)[number];

/** The states in the order a town leads with them when it is named: open, heard, closed. */
export const LEAD_STATES = ['open', 'heard', 'closed'] as const satisfies readonly MarkState[];

/** What a town (or a count of towns) holds in each state. */
export type StateCounts = Readonly<Record<MarkState, number>>;

/** One town on the map: its place and its count in each state. */
export interface MapMark {
  readonly name: string;
  readonly x: number;
  readonly y: number;
  readonly heard: number;
  readonly closed: number;
  readonly open: number;
}

/** How many placed towns show each state. */
export type MarkLegend = StateCounts;

/** The towns that have a place on the map, in the ledger's order; an unplaceable town stays off. */
export function marksOfTowns(
  towns: readonly LedgerTown[],
  place: (town: string) => MapPoint | null
): readonly MapMark[] {
  return towns.flatMap(({ town, heard, closed, open }) => {
    const point = place(town);
    return point ? [{ name: town, x: point.x, y: point.y, heard, closed, open }] : [];
  });
}

/** The open-vote pins as marks: a pin is a town with open votes and nothing else counted. */
export const marksOfPins = (pins: readonly MapPin[]): readonly MapMark[] =>
  pins.map(({ name, x, y, count }) => ({ name, x, y, heard: 0, closed: 0, open: count }));

/** The legend: for each state, how many of the towns show it. */
export const legendOf = (marks: readonly StateCounts[]): MarkLegend => ({
  heard: marks.filter((mark) => mark.heard > 0).length,
  closed: marks.filter((mark) => mark.closed > 0).length,
  open: marks.filter((mark) => mark.open > 0).length,
});

/** The state a town leads with when it is named: the first of `LEAD_STATES` it holds. */
export const leadStateOf = (mark: StateCounts): MarkState | null =>
  LEAD_STATES.find((state) => mark[state] > 0) ?? null;

/**
 * How large a town's heard ring prints, 0 to 1: its share of the most heard
 * town's count, as an area, so the ring's width grows with the square root.
 */
export function heardScaleOf(marks: readonly MapMark[]): (mark: MapMark) => number {
  const most = Math.max(0, ...marks.map((mark) => mark.heard));
  return (mark) => (most > 0 ? Math.sqrt(mark.heard / most) : 0);
}
