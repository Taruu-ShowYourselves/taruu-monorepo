/**
 * What the people board decides as the reader works it (docs/HOME_CANVAS_BUILD.md §4.5): which
 * rows a faction and a search leave, how many print before "show all", how a seat reads under a
 * filter, and the score dial's arc. Pure: no React, no DOM; the client island and the tests read
 * the same rules.
 */
import { scoreBand, type Band } from '@/lib/civic/score';
import type { MembersTab, PersonRow } from './people-model';

/**
 * Rows printed before "show all", by the board's width (the canvas's LAYOUT): about six rows of
 * the wide grid, about one phone screen of rows. The wide count prints; the narrow one is the
 * container's cut of it (`beyondNarrow`), so the markup is the same at every width.
 */
export const FIRST = { wide: 24, narrow: 8 } as const;

/** The members' filter: everyone seated, one faction, or the persons without a seat. */
export type FactionFilter =
  | { readonly kind: 'all' }
  | { readonly kind: 'faction'; readonly key: string }
  | { readonly kind: 'unseated' };

export const ALL: FactionFilter = { kind: 'all' };

export const sameFilter = (a: FactionFilter, b: FactionFilter): boolean =>
  a.kind === b.kind && (a.kind !== 'faction' || (b.kind === 'faction' && a.key === b.key));

/**
 * The members a filter leaves, before the search. "Everyone" is the seat holders; a search
 * under it also reaches the persons without a seat, so a name on the roster is always found.
 */
export function membersOf(
  tab: MembersTab,
  filter: FactionFilter,
  query = ''
): readonly PersonRow[] {
  if (filter.kind === 'unseated') return tab.unseated;
  if (filter.kind === 'faction') return tab.seated.filter((row) => row.faction === filter.key);
  return normalise(query) === '' ? tab.seated : [...tab.seated, ...tab.unseated];
}

/**
 * Text as a search compares it: case folded, the quote marks Hebrew abbreviations are typed with
 * dropped (ש״ס, ש"ס and שס find each other), runs of space as one.
 */
export const normalise = (text: string): string =>
  text
    .toLocaleLowerCase()
    .replace(/["'`\u05F3\u05F4\u2018\u2019\u201C\u201D]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

export const matches = (row: PersonRow, query: string): boolean => {
  const wanted = normalise(query);
  return wanted === '' || normalise(`${row.name} ${row.line}`).includes(wanted);
};

export interface Visible {
  /** Every row the search leaves. */
  readonly found: readonly PersonRow[];
  /** The rows printed: all of them once shown in full, else the wide count. */
  readonly shown: readonly PersonRow[];
  /** "Show all" has more to print at the narrow width / at the wide width. */
  readonly moreNarrow: boolean;
  readonly moreWide: boolean;
}

/** The search first, then the cut: a filter never hides a row the cut would have shown. */
export function visibleOf(rows: readonly PersonRow[], query: string, expanded: boolean): Visible {
  const found = rows.filter((row) => matches(row, query));
  const shown = expanded ? found : found.slice(0, FIRST.wide);
  return {
    found,
    shown,
    moreNarrow: !expanded && found.length > FIRST.narrow,
    moreWide: !expanded && found.length > FIRST.wide,
  };
}

/** A row past the narrow cut: the container hides it until "show all". */
export const beyondNarrow = (index: number, expanded: boolean): boolean =>
  !expanded && index >= FIRST.narrow;

/**
 * Whether a tab's dials print: when any row of the whole read carries a score. Taken before any
 * filter, so a search never claims that nobody is scored; zero is a score.
 */
export const anyScored = (rows: readonly PersonRow[]): boolean =>
  rows.some((row) => row.score !== null);

/** How a seat reads under the filter: its faction's mark, dimmed, or vacant. */
export type SeatState = 'lit' | 'dim' | 'vacant';

export function seatStateOf(
  owner: number | null,
  filter: FactionFilter,
  tab: Pick<MembersTab, 'factions'>
): SeatState {
  if (owner === null) return 'vacant';
  if (filter.kind === 'all') return 'lit';
  if (filter.kind === 'unseated') return 'dim';
  return tab.factions[owner]?.key === filter.key ? 'lit' : 'dim';
}

/**
 * A faction's dot in the list, as the board draws it: the sheet's ink while it is in the chosen
 * set, the line's grey while another is chosen; the persons without a seat keep their own grey.
 */
export type DotState = 'lit' | 'dim' | 'apart';

export function dotStateOf(entry: FactionFilter, chosen: FactionFilter): DotState {
  if (entry.kind === 'unseated') return 'apart';
  return chosen.kind === 'all' || sameFilter(entry, chosen) ? 'lit' : 'dim';
}

/* ---- the dial ------------------------------------------------------------ */

/**
 * The dial's drawing, in its own viewBox: a half circle from -100 on the left to +100 on the
 * right, 0 at the top (the canvas's `DIAL`).
 */
export const DIAL = { width: 48, height: 30, cx: 24, cy: 26, r: 20, tick: [3, 9] } as const;

const SCALE = 100;

const pointOf = (value: number): string => {
  const angle = Math.PI * (1 - (value + SCALE) / (2 * SCALE));
  const x = DIAL.cx + DIAL.r * Math.cos(angle);
  const y = DIAL.cy - DIAL.r * Math.sin(angle);
  return `${x.toFixed(2)} ${y.toFixed(2)}`;
};

/** The whole scale, as the dial's track. */
export const DIAL_TRACK = `M${pointOf(-SCALE)}A${DIAL.r} ${DIAL.r} 0 0 1 ${pointOf(SCALE)}`;

/** The arc from 0 to the score; none for zero or an unmeasured score. */
export function dialArcOf(score: number | null): string | null {
  if (score === null || score === 0) return null;
  const value = Math.max(-SCALE, Math.min(SCALE, score));
  return `M${pointOf(0)}A${DIAL.r} ${DIAL.r} 0 0 ${value > 0 ? 1 : 0} ${pointOf(value)}`;
}

/** The score's band, on the one reading every score surface shares (`scoreBand`). */
export const dialBandOf = (score: number | null): Band => scoreBand(score);
