/**
 * One accent, one meaning (reels 39, 43): a destructive act never shares the accent's hue.
 * Every seed colour with chroma at or above `minChroma` reserves its hue ± `reserve` degrees
 * (bento-lab's hue reserve); near-neutrals reserve nothing. Danger keeps its lightness and
 * chroma and moves to the nearest hue outside the accent's reserve.
 */
import type { Oklch } from './color.ts';
import type { Seed } from './seed.ts';

/** The angle between two hues, 0-180 degrees. */
export const hueDistance = (a: number, b: number): number => {
  const d = (((a - b) % 360) + 360) % 360;
  return Math.min(d, 360 - d);
};

/** Two colours share a reserve when both are colourful and their hues sit nearer than two reserves. */
export const sharesReserve = (a: Oklch, b: Oklch, reserve: number, minChroma: number): boolean =>
  a[1] >= minChroma && b[1] >= minChroma && hueDistance(a[2], b[2]) < 2 * reserve;

/** `own` moved to the nearest hue two reserves from `other`, on the side it already leans to. */
export const outsideReserve = (
  own: Oklch,
  other: Oklch,
  reserve: number,
  minChroma: number
): Oklch => {
  if (!sharesReserve(own, other, reserve, minChroma)) return own;
  const lean = ((((own[2] - other[2]) % 360) + 540) % 360) - 180;
  const side = lean < 0 ? -1 : 1;
  return [own[0], own[1], (((other[2] + side * 2 * reserve) % 360) + 360) % 360];
};

/** The seed with danger moved out of the accent's reserve. */
export const distinctRoles = (s: Seed): Seed => ({
  ...s,
  color: {
    ...s.color,
    danger: outsideReserve(s.color.danger, s.color.accent, s.hue.reserve, s.hue.minChroma),
  },
});
