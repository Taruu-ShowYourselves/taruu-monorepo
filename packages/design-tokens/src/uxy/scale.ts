/** Fluid type and the nested radius (§3). The role and step tables live in the seed. */
import { CSS_PX_PER_REM } from './constants.ts';
import type { Seed } from './seed.ts';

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

const lastStep = (s: Seed): number => Math.max(...s.type.roles.map(([, step]) => step));

/** 0 at the first heading step, 1 at the largest role. */
const headingShare = (s: Seed, step: number): number => {
  const span = lastStep(s) - s.type.headingFrom;
  return span <= 0 ? 1 : (step - s.type.headingFrom) / span;
};

const lerp = (a: number, b: number, t: number): number => round(a + (b - a) * t);

export const isHeading = (s: Seed, step: number): boolean => step >= s.type.headingFrom;

export const leadingOf = (s: Seed, step: number): number =>
  isHeading(s, step)
    ? lerp(s.type.leadingHeadingFrom, s.type.leadingHeadingTo, headingShare(s, step))
    : s.type.leadingText;

/** Letter spacing in em: reading roles 0, headings tighten as they grow. */
export const trackingOf = (s: Seed, step: number): number =>
  isHeading(s, step)
    ? lerp(s.type.trackingHeadingFrom, s.type.trackingHeadingTo, headingShare(s, step))
    : 0;

/**
 * CSS clamp() between the endpoints over the fluid viewport (Utopia). The vw term is exact
 * when the root is CSS_PX_PER_REM; the rem endpoints still follow the reader's text size.
 */
export const fluidClamp = (size: FluidSize, fromRem: number, toRem: number): string => {
  if (size.min === size.max) return `${size.min}rem`;
  const slope = (size.max - size.min) / (toRem - fromRem);
  const intercept = size.min - slope * fromRem;
  const fmt = (n: number): string => String(Math.round(n * 1e4) / 1e4);
  // A step may shrink as the viewport grows (a fixed base under a growing ratio): the slope
  // then falls, and clamp's bounds still go lower first, or the browser holds the lower one.
  const [lower, upper] = size.min <= size.max ? [size.min, size.max] : [size.max, size.min];
  return `clamp(${fmt(lower)}rem, ${fmt(intercept)}rem + ${fmt(slope * 100)}vw, ${fmt(upper)}rem)`;
};

/** px of a rem length at the initial root size. */
export const remToPx = (rem: number): number => rem * CSS_PX_PER_REM;

/**
 * Nested radius (reel 38): inner = max(chip, outer - inset); a pill once it reaches half
 * the shape's height. All lengths in one unit.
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
