/** Space steps and roles, the fluid type roles, and the sizes derived from the tap (§3). */
import type { Seed } from './seed';

/** Space steps emitted, in multiples of the 4 px base (reel 25). */
export const SPACE_STEPS = [1, 2, 3, 4, 5, 6, 7, 8, 10, 12, 16] as const;

/**
 * Space roles name a step, never a length. Inside a group stays smaller than around it:
 * near < row < group (reels 12, 17, 25); each holder one step inside the one that holds it
 * (pad.row < pad.card < pad.tile); a dialog's padding even on every side (reel 08).
 */
export const SPACE_ROLES = {
  near: { step: 1, does: 'A label to its value.' },
  row: { step: 2, does: 'One row to the next.' },
  gutter: { step: 3, does: 'Between tiles on a sheet.' },
  group: { step: 5, does: 'One group to the next: more space between groups than within.' },
  'pad.row': { step: 3, does: 'Inline edge a table head, its rows and its pager share.' },
  'pad.card': { step: 4, does: 'Inset of a card.' },
  'pad.tile': { step: 5, does: 'Inset of a tile, the outermost holder.' },
  'pad.dialog': { step: 6, does: 'A dialog, even on every side.' },
} as const satisfies Record<string, { step: (typeof SPACE_STEPS)[number]; does: string }>;

/** Type roles by scale step; a figure's part stands two steps under its value (reel 35). */
export const TYPE_ROLES = [
  ['caption', -2],
  ['small', -1],
  ['body', 0],
  ['lead', 1],
  ['subhead', 2],
  ['heading', 3],
  ['title', 4],
  ['display', 5],
] as const;
export type TypeRole = (typeof TYPE_ROLES)[number][0];

const FIRST_HEADING = 2;
const LAST_STEP = 5;

export interface FluidSize {
  readonly min: number;
  readonly max: number;
}

const round = (n: number): number => Math.round(n * 1e4) / 1e4;

/** rem at both endpoints, never under the floor. */
export const fluidSize = (s: Seed, step: number): FluidSize => ({
  min: round(Math.max(s.type.floor, s.type.baseMin * s.type.ratioMin ** step)),
  max: round(Math.max(s.type.floor, s.type.baseMax * s.type.ratioMax ** step)),
});

const headingShare = (step: number): number => (step - FIRST_HEADING) / (LAST_STEP - FIRST_HEADING);
const lerp = (a: number, b: number, t: number): number => round(a + (b - a) * t);

export const leadingOf = (s: Seed, step: number): number =>
  step < FIRST_HEADING
    ? s.type.leadingText
    : lerp(s.type.leadingHeadingFrom, s.type.leadingHeadingTo, headingShare(step));

/** Letter spacing in em: reading roles 0, headings tighten as they grow. */
export const trackingOf = (s: Seed, step: number): number =>
  step < FIRST_HEADING
    ? 0
    : lerp(s.type.trackingHeadingFrom, s.type.trackingHeadingTo, headingShare(step));

/** CSS clamp() between the endpoints over the fluid viewport (Utopia). Assumes 16 px/rem for vw. */
export const fluidClamp = (size: FluidSize, fromRem: number, toRem: number): string => {
  if (size.min === size.max) return `${size.min}rem`;
  const slope = (size.max - size.min) / (toRem - fromRem);
  const intercept = size.min - slope * fromRem;
  const fmt = (n: number): string => String(Math.round(n * 1e4) / 1e4);
  return `clamp(${fmt(size.min)}rem, ${fmt(intercept)}rem + ${fmt(slope * 100)}vw, ${fmt(size.max)}rem)`;
};

/**
 * Nested radius (reel 38): inner = max(chip, outer - inset); a pill once it reaches half
 * the shape's height. All in the same unit.
 */
export const nestedRadius = (
  outer: number,
  inset: number,
  chip: number,
  height?: number
): number => {
  const r = Math.max(chip, outer - inset);
  return height !== undefined && r >= height / 2 ? height / 2 : r;
};
