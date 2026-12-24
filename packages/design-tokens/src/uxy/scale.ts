/** Fluid type and the nested radius (§3). The role and step tables live in the seed. */
import { CSS_PX_PER_REM } from './constants.ts';
import { err, ok, type Result } from './result.ts';
import type { AnchoredType, Seed } from './seed.ts';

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
 * Python's round(x, places) for x >= 0: the nearest `places`-decimal of x's exact binary value,
 * an exact tie to the even digit. The canvas sheet's generator rounds its sizes so.
 */
export const roundDecimal = (x: number, places: number): number => {
  const exact = x.toFixed(100);
  const [whole = '0', frac = ''] = exact.split('.');
  const tie = /^50*$/.test(frac.slice(places));
  const kept = places > 0 ? frac.slice(0, places) : whole;
  return tie && Number(kept.slice(-1)) % 2 === 0
    ? Number(`${whole}.${frac.slice(0, places)}`)
    : Number(x.toFixed(places));
};

/** One type role as derive emits it: both endpoints (rem), its leading and its tracking (em). */
export interface TypeLevel {
  readonly role: string;
  readonly size: FluidSize;
  readonly heading: boolean;
  readonly leading: number;
  readonly tracking: number;
  /** The rule that sized it, for its provenance. */
  readonly rule: string;
  /** Its step on the scale: base × ratio^step (house), or on the fill's ratio from its lower anchor. */
  readonly step: number | null;
}

const px = (rem: number): number => rem * CSS_PX_PER_REM;
const rem = (pixels: number): number => round(pixels / CSS_PX_PER_REM);

/** Every role in the house mode: base × ratio^step at each endpoint; leading and tracking by step. */
const houseLevels = (s: Seed): readonly TypeLevel[] =>
  s.type.roles.map(([role, step]) => ({
    role,
    size: fluidSize(s, step),
    heading: isHeading(s, step),
    leading: s.type.leading[role] ?? leadingOf(s, step),
    tracking: s.type.track[role] ?? trackingOf(s, step),
    rule: 'base * ratio^step at each endpoint, never under seed.type.floor',
    step,
  }));

interface Sized {
  readonly role: string;
  readonly desktop: number;
  readonly step: number | null;
  readonly kind: 'anchor' | 'fill' | 'beyond';
}

/**
 * The anchored mode (docs/DESIGN_TOKENS.md §11.6): the anchors as given at the wide endpoint; the
 * fill between its two end anchors one ratio, (upper ÷ lower)^(1/steps), each level rounded to
 * 0.1 px; levels beyond on the same ratio; the narrow endpoint each wide size, as rounded, times
 * the phone's body over the body, rounded to 0.1 px, never under the floor. Headings are the
 * fill's levels above its lower anchor and the levels beyond; their leading and tracking run as the
 * house's do, from the first heading to the largest, unless the seed names a role's own.
 */
const anchoredLevels = (s: Seed, a: AnchoredType): Result<readonly TypeLevel[]> => {
  const given = new Map(a.anchors);
  const [lower, lowStep] = a.fill[0] as readonly [string, number];
  const [upper, highStep] = a.fill[a.fill.length - 1] as readonly [string, number];
  const low = given.get(lower) as number;
  const ratio = ((given.get(upper) as number) / low) ** (1 / (highStep - lowStep));
  const at = (step: number): number => roundDecimal(low * ratio ** (step - lowStep), 1);
  const body = given.get('body');
  if (body === undefined) return err('seed.type.anchors: the phone scales from the body; no body');
  const sized: readonly Sized[] = [
    ...a.anchors.map(([role, desktop]) => ({
      role,
      desktop,
      step: a.fill.find(([r]) => r === role)?.[1] ?? null,
      kind: 'anchor' as const,
    })),
    ...a.fill
      .slice(1, -1)
      .map(([role, step]) => ({ role, desktop: at(step), step, kind: 'fill' as const })),
    ...a.beyond.map(([role, steps]) => ({
      role,
      desktop: at(highStep + steps),
      step: highStep + steps,
      kind: 'beyond' as const,
    })),
  ].sort((x, y) => x.desktop - y.desktop);
  const flat = sized.filter((x, i) => i > 0 && x.desktop <= (sized[i - 1] as Sized).desktop);
  if (flat.length > 0)
    return err(`seed.type: ${flat.map((x) => x.role).join(', ')} not larger than the role below`);
  const factor = a.phoneBody / body;
  const floor = px(s.type.floor);
  const firstHeading = (a.fill[1] as readonly [string, number])[1];
  const headings = sized.filter(
    (x) => x.step !== null && x.step >= firstHeading && x.role !== lower
  );
  const lastStep = Math.max(...headings.map((x) => x.step as number));
  const share = (step: number): number =>
    lastStep === firstHeading ? 1 : (step - firstHeading) / (lastStep - firstHeading);
  const rules: Readonly<Record<Sized['kind'], string>> = {
    anchor: "the owner's size at the wide endpoint (seed.type.anchors)",
    fill: `lower anchor * (upper / lower)^(step / steps), ratio ${ratio.toFixed(4)}, rounded to 0.1 px`,
    beyond: `the fill's ratio ${ratio.toFixed(4)} past its upper anchor, rounded to 0.1 px`,
  };
  return ok(
    sized.map((x) => {
      const heading = headings.includes(x);
      const t = heading ? share(x.step as number) : 0;
      return {
        role: x.role,
        size: {
          min: rem(Math.max(floor, roundDecimal(x.desktop * factor, 1))),
          max: rem(x.desktop),
        },
        heading,
        leading:
          s.type.leading[x.role] ??
          (heading
            ? lerp(s.type.leadingHeadingFrom, s.type.leadingHeadingTo, t)
            : s.type.leadingText),
        tracking:
          s.type.track[x.role] ??
          (heading ? lerp(s.type.trackingHeadingFrom, s.type.trackingHeadingTo, t) : 0),
        rule: `${rules[x.kind]}; the narrow endpoint that size * seed.type.phone / body, rounded to 0.1 px, never under seed.type.floor`,
        step: x.step,
      };
    })
  );
};

/** The type scale a seed derives, in either mode, smallest role first. */
export const typeLevels = (s: Seed): Result<readonly TypeLevel[]> =>
  s.type.anchored ? anchoredLevels(s, s.type.anchored) : ok(houseLevels(s));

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
