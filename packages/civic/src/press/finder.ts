/**
 * The town finder's list (docs/SITE_BENTO_LIVE.md §7): every authority the
 * site names, in the registry's order, the largest first, with the
 * spellings residents type. An authority the registry could not place is
 * still found; the reader's own town, when they chose one, leads.
 */

import { MUNICIPALITIES, MUNICIPALITY_GEO, type MunicipalityKind } from '@sync/shared';

export interface FinderEntry {
  readonly name: string;
  /** Null for an authority the registry could not place. */
  readonly kind: MunicipalityKind | null;
  /** Residents by the registry's latest count; null where it states none. */
  readonly population: number | null;
  readonly aliases: readonly string[];
}

const PLACED: readonly FinderEntry[] = MUNICIPALITY_GEO.map((geo) => ({
  name: geo.name,
  kind: geo.kind,
  population: geo.population,
  aliases: geo.aliases,
}));

const placed = new Set(PLACED.map((entry) => entry.name));

/** Every authority, placed ones first in the registry's order, then the rest by name. */
export const FINDER_ENTRIES: readonly FinderEntry[] = [
  ...PLACED,
  ...(MUNICIPALITIES as readonly string[])
    .filter((name) => !placed.has(name))
    .sort((a, b) => a.localeCompare(b, 'he'))
    .map((name) => ({ name, kind: null, population: null, aliases: [] })),
];

/** The list for a reader whose town is `home`: that town first, the rest as they stand. */
export const finderEntriesFor = (home: string | null): readonly FinderEntry[] => {
  const own = home === null ? undefined : FINDER_ENTRIES.find((entry) => entry.name === home);
  return own ? [own, ...FINDER_ENTRIES.filter((entry) => entry !== own)] : FINDER_ENTRIES;
};
