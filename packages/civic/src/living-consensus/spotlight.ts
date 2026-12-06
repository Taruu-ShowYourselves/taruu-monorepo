/**
 * The spotlight's geometry as data (docs/HOME_SPOTLIGHT.md §3.2): where each
 * vote of a ranked set stands relative to the vote in the spotlight, where
 * the spotlight goes next, and how a link names the vote it opens on.
 *
 * Distances are in reading order, never screen sides: +1 is the next vote,
 * which the page prints on its inline-end side through one direction
 * variable, so one model serves both editions. The set turns as a wheel:
 * a vote stands the shorter way round from the spotlight, so the cascade
 * fills both sides on every vote, the most pressing one included, and a
 * step past either end comes round to the other. Pure: no React, no DOM.
 */

import { isDemoBoothId } from './demo-booth';

/** One vote's place around the spotlight. */
export interface SpotlightSlot {
  /** The vote's position in the ranked set, from 0. */
  readonly index: number;
  /** Signed steps from the spotlight in reading order: 0 is the spotlight, +1 the next vote. */
  readonly distance: number;
  /** Within `reach` of the spotlight, so printed beside it; the rest stand parked. */
  readonly shown: boolean;
}

/** The spotlight's index within a set of `count`, whatever was asked: 0 for an empty set. */
export const clampSpotlight = (count: number, spotlight: number): number =>
  count <= 0 || !Number.isFinite(spotlight)
    ? 0
    : Math.min(count - 1, Math.max(0, Math.trunc(spotlight)));

/** `value` brought into `0..count-1`, counting round the wheel. */
const around = (count: number, value: number): number => ((value % count) + count) % count;

/**
 * Signed steps from `at` to `index` the shorter way round a wheel of
 * `count`; halfway round, on an even count, counts forward.
 */
const distanceOf = (count: number, at: number, index: number): number => {
  const forward = around(count, index - at);
  return forward > count / 2 ? forward - count : forward;
};

/** Every vote's slot around the spotlight, in the set's order. */
export const spotlightSlots = (
  count: number,
  spotlight: number,
  reach: number
): readonly SpotlightSlot[] => {
  const size = Math.max(0, Math.trunc(count));
  const at = clampSpotlight(size, spotlight);
  return Array.from({ length: size }, (_, index) => {
    const distance = distanceOf(size, at, index);
    return { index, distance, shown: Math.abs(distance) <= reach };
  });
};

/** The spotlight after `step` moves in reading order, coming round past either end. */
export const spotlightStep = (count: number, spotlight: number, step: number): number => {
  const size = Math.max(0, Math.trunc(count));
  return size === 0 || !Number.isFinite(step)
    ? 0
    : around(size, clampSpotlight(size, spotlight) + Math.trunc(step));
};

/** Whether a move goes anywhere, the controls' enabled state: on any set of two or more. */
export const canStep = (count: number, spotlight: number, step: number): boolean =>
  spotlightStep(count, spotlight, step) !== clampSpotlight(count, spotlight);

/** The spotlight's place as the reader counts it: the first vote is 1. */
export interface SpotlightPosition {
  readonly ordinal: number;
  readonly count: number;
}

export const spotlightPosition = (count: number, spotlight: number): SpotlightPosition => ({
  ordinal: count <= 0 ? 0 : clampSpotlight(count, spotlight) + 1,
  count: Math.max(0, Math.trunc(count)),
});

/**
 * The spotlight of a vote id in the set; the first vote when the id is
 * absent or no longer in it (a re-read that closed it), so a reorder keeps
 * the reader's vote and a lost one falls back to the most pressing.
 */
export const spotlightOf = (ids: readonly string[], id: string | null): number => {
  const at = id === null ? -1 : ids.indexOf(id);
  return at < 0 ? 0 : at;
};

/* ---- the link's hash ----------------------------------------------------- */

const HASH_KEY = 'v';
/** A vote's id as the record keeps it. */
const VOTE_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The hash that opens the spotlight on `id`. */
export const spotlightHash = (id: string): string => `#${HASH_KEY}=${id}`;

/**
 * The vote id a hash names, or null when it names none (any other hash, a
 * malformed id). A record's id, or one of the demo booth's invented votes,
 * so the demo's spotlight follows its link as the record's does.
 */
export const voteOfHash = (hash: string): string | null => {
  const value = new URLSearchParams(hash.replace(/^#/, '')).get(HASH_KEY);
  if (value === null) return null;
  if (VOTE_ID.test(value)) return value.toLowerCase();
  return isDemoBoothId(value) ? value : null;
};
