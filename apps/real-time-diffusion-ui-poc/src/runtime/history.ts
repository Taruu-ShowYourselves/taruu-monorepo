/**
 * The URL's place in the document (docs/REAL_TIME_DIFFUSION_UI.md §7): the
 * section as the hash, the offset inside it in floor-rems as `y`, so a place
 * survives a resize and a re-layout. Pure.
 */

import { isVoteVariant, type VoteVariant } from '@sync/civic/living-consensus/civic-votes';
import { isLook, type Look } from '../tokens';
import type { SectionSpan } from './frames';

export interface Place {
  readonly section: string | null;
  /** Offset from the section's top, in floor-rems. */
  readonly offset: number;
}

/** The place a scroll position is at: the last section that starts at or above it. */
export function placeOf(sections: readonly SectionSpan[], scrollY: number, floor: number): Place {
  const section = [...sections].reverse().find(({ y }) => y <= scrollY) ?? sections[0];
  if (!section) return { section: null, offset: 0 };
  return { section: section.id, offset: Math.max(0, scrollY - section.y) / floor };
}

/** The scroll position of a place, or null when its section is not on the page. */
export function scrollOf(
  sections: readonly SectionSpan[],
  place: Place,
  floor: number
): number | null {
  if (place.section === null) return null;
  const section = sections.find(({ id }) => id === place.section);
  return section ? section.y + place.offset * floor : null;
}

const OFFSET_PLACES = 2;

/** The URL's town (`?m=`), or null; a town is only ever one of the municipalities. */
export const readTown = (
  url: URL,
  isTown: (name: string | null) => name is string
): string | null => {
  const named = url.searchParams.get('m');
  return isTown(named) ? named : null;
};

/** The URL with the town written, or with none. */
export function writeTown(url: URL, town: string | null): URL {
  const next = new URL(url.href);
  if (town === null) next.searchParams.delete('m');
  else next.searchParams.set('m', town);
  return next;
}

/** The URL's look (`?look=`), plain when absent or not a look (§13.2). */
export const readLook = (url: URL): Look => {
  const named = url.searchParams.get('look');
  return isLook(named) ? named : 'plain';
};

/** The URL with the look written; plain is the absence of one. */
export function writeLook(url: URL, look: Look): URL {
  const next = new URL(url.href);
  if (look === 'plain') next.searchParams.delete('look');
  else next.searchParams.set('look', look);
  return next;
}

/**
 * The URL's version of the votes section (`?v=`, docs/REAL_TIME_DIFFUSION_UI.md
 * §13.12), or null for the homepage's own; a version is only ever one of
 * `VOTE_VARIANTS`.
 */
export const readVersion = (url: URL): VoteVariant | null => {
  const named = url.searchParams.get('v');
  return named !== null && isVoteVariant(named) ? named : null;
};

/** The URL with the version written; the homepage's own is the absence of one. */
export function writeVersion(url: URL, version: VoteVariant | null): URL {
  const next = new URL(url.href);
  if (version === null) next.searchParams.delete('v');
  else next.searchParams.set('v', version);
  return next;
}

export function writePlace(url: URL, place: Place): URL {
  const next = new URL(url.href);
  next.hash = place.section ?? '';
  if (place.section !== null && place.offset > 0) {
    next.searchParams.set('y', place.offset.toFixed(OFFSET_PLACES));
  } else next.searchParams.delete('y');
  return next;
}

export function readPlace(url: URL): Place {
  const section = url.hash.length > 1 ? decodeURIComponent(url.hash.slice(1)) : null;
  const offset = Number.parseFloat(url.searchParams.get('y') ?? '0');
  return { section, offset: Number.isFinite(offset) && offset > 0 ? offset : 0 };
}
