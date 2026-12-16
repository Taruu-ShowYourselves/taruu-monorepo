/**
 * The typed inputs derive reads from a seed tree (uxy/seed.tokens.json merged with a product
 * seed). Every input is checked for presence, type and range; all problems are reported at once.
 */
import type { Oklch } from './color.ts';
import {
  hasPath,
  readDimension,
  readNumber,
  readNumberGroup,
  readOklch,
  type NumberEntry,
  type Tree,
} from './dtcg.ts';
import { all, chain, err, map, ok, type Result } from './result.ts';

/** Space roles derive reads by name: the radius family is concentric at these paddings. */
export const HOLDER_PADS = ['pad.card', 'pad.tile'] as const;
export type HolderPad = (typeof HOLDER_PADS)[number];

export interface Role {
  readonly step: number;
  readonly does: string;
}

export interface Seed {
  readonly color: {
    readonly ink: Oklch;
    readonly paper: Oklch;
    readonly ground: Oklch;
    readonly accent: Oklch;
    readonly danger: Oklch;
  };
  readonly night: {
    readonly groundL: number;
    readonly inkL: number;
    /** The night's hue and chroma: the ink's unless the seed names its own (`seed.night.hue`). */
    readonly hue: number;
    readonly chroma: number;
    /** The night ink's hue and chroma: the night's unless the seed names its own (`seed.night.inkHue`). */
    readonly inkHue: number;
    readonly inkChroma: number;
  };
  readonly hue: { readonly reserve: number; readonly minChroma: number };
  readonly shadow: {
    readonly edge: { readonly y: number; readonly blur: number; readonly alpha: number };
    readonly lift: {
      readonly y: number;
      readonly ratio: number;
      readonly blur: number;
      readonly alpha: number;
      readonly fall: number;
    };
  };
  readonly type: {
    readonly baseMin: number;
    readonly baseMax: number;
    readonly ratioMin: number;
    readonly ratioMax: number;
    readonly floor: number;
    readonly leadingText: number;
    readonly leadingControl: number;
    readonly leadingHeadingFrom: number;
    readonly leadingHeadingTo: number;
    readonly trackingHeadingFrom: number;
    readonly trackingHeadingTo: number;
    /** Role name → scale step, in document order. */
    readonly roles: ReadonlyArray<readonly [name: string, step: number]>;
    readonly headingFrom: number;
  };
  readonly space: {
    readonly base: number;
    readonly maxStep: number;
    /** Role path (`near`, `pad.card`) → its step. */
    readonly roles: Readonly<Record<string, Role>> & Readonly<Record<HolderPad, Role>>;
  };
  readonly radius: { readonly chip: number; readonly field: number };
  readonly contrast: {
    readonly text: number;
    readonly nonText: number;
    readonly line: number;
    readonly well: number;
  };
  readonly size: { readonly tap: number; readonly dense: number };
  readonly layout: {
    readonly narrow: number;
    readonly fluidMin: number;
    readonly fluidMax: number;
  };
  readonly opacity: { readonly outline: number };
  readonly state: { readonly tint: number; readonly alertTint: number };
}

const within =
  (min: number, max: number, what: string) =>
  (path: string) =>
  (r: Result<number>): Result<number> =>
    chain(r, (v) => (v >= min && v <= max ? ok(v) : err(`${path}: ${v} is not ${what}`)));

const share = within(0, 1, 'a share in [0, 1]');
const ratio = within(1, 21, 'a contrast ratio in [1, 21]');
const positive = within(Number.MIN_VALUE, Number.MAX_VALUE, 'positive');
const lightness = within(0, 1, 'an OKLCH lightness in [0, 1]');

const num = (
  t: Tree,
  path: string,
  check?: (p: string) => (r: Result<number>) => Result<number>
) => (check ? check(path)(readNumber(t, path)) : readNumber(t, path));
const dim = (t: Tree, path: string, unit: 'px' | 'rem') =>
  positive(path)(readDimension(t, path, unit));

/** An optional input: absent, it reads as null (its default is the reader's); present, it is checked. */
const optional = <T>(t: Tree, path: string, read: () => Result<T>): Result<T | null> =>
  hasPath(t, path) ? read() : ok(null);

const color = (t: Tree, path: string): Result<Oklch> =>
  chain(readOklch(t, path), ([l, c, h]) =>
    l < 0 || l > 1
      ? err(`${path}: lightness ${l} is not in [0, 1] (OKLCH L is a fraction, not a percent)`)
      : c < 0 || c > 0.5
        ? err(`${path}: chroma ${c} is not in [0, 0.5]`)
        : h < 0 || h > 360
          ? err(`${path}: hue ${h} is not in [0, 360]`)
          : ok([l, c, h] as const)
  );

const steps = (
  entries: readonly NumberEntry[],
  path: string,
  max?: number
): Result<readonly NumberEntry[]> => {
  const bad = entries.filter(
    (e) => !Number.isInteger(e.value) || (max !== undefined && (e.value < 1 || e.value > max))
  );
  return bad.length > 0
    ? err(
        `${path}: ${bad.map((e) => `${e.path}=${e.value}`).join(', ')} must be whole steps${max ? ` in [1, ${max}]` : ''}`
      )
    : ok(entries);
};

/** Read every input; a missing, mistyped or out-of-range one is reported, all at once. */
export const readSeed = (t: Tree): Result<Seed, readonly string[]> => {
  const maxStep = num(t, 'seed.space.maxStep');
  const r = all({
    ink: color(t, 'seed.color.ink'),
    paper: color(t, 'seed.color.paper'),
    ground: color(t, 'seed.color.ground'),
    accent: color(t, 'seed.color.accent'),
    danger: color(t, 'seed.color.danger'),
    groundL: num(t, 'seed.night.groundL', lightness),
    inkL: num(t, 'seed.night.inkL', lightness),
    nightHue: optional(t, 'seed.night.hue', () =>
      num(t, 'seed.night.hue', within(0, 360, 'a hue in [0, 360] degrees'))
    ),
    nightChroma: optional(t, 'seed.night.chroma', () =>
      num(t, 'seed.night.chroma', within(0, 0.5, 'a chroma in [0, 0.5]'))
    ),
    nightInkHue: optional(t, 'seed.night.inkHue', () =>
      num(t, 'seed.night.inkHue', within(0, 360, 'a hue in [0, 360] degrees'))
    ),
    nightInkChroma: optional(t, 'seed.night.inkChroma', () =>
      num(t, 'seed.night.inkChroma', within(0, 0.5, 'a chroma in [0, 0.5]'))
    ),
    hueReserve: num(t, 'seed.hue.reserve', within(0, 90, 'a hue reserve in [0, 90] degrees')),
    minChroma: num(t, 'seed.hue.minChroma', within(0, 0.5, 'a chroma in [0, 0.5]')),
    edgeY: dim(t, 'seed.shadow.edge.y', 'px'),
    edgeBlur: dim(t, 'seed.shadow.edge.blur', 'px'),
    edgeAlpha: num(t, 'seed.shadow.edge.alpha', share),
    liftY: dim(t, 'seed.shadow.lift.y', 'px'),
    liftRatio: num(t, 'seed.shadow.lift.ratio', within(1, 10, 'a ratio in [1, 10]')),
    liftBlur: num(t, 'seed.shadow.lift.blur', positive),
    liftAlpha: num(t, 'seed.shadow.lift.alpha', share),
    liftFall: num(t, 'seed.shadow.lift.fall', share),
    baseMin: dim(t, 'seed.type.baseMin', 'rem'),
    baseMax: dim(t, 'seed.type.baseMax', 'rem'),
    ratioMin: num(t, 'seed.type.ratioMin', within(1, 2, 'a scale ratio in [1, 2]')),
    ratioMax: num(t, 'seed.type.ratioMax', within(1, 2, 'a scale ratio in [1, 2]')),
    floor: dim(t, 'seed.type.floor', 'rem'),
    leadingText: num(t, 'seed.type.leadingText', positive),
    leadingControl: num(t, 'seed.type.leadingControl', positive),
    leadingHeadingFrom: num(t, 'seed.type.leadingHeadingFrom', positive),
    leadingHeadingTo: num(t, 'seed.type.leadingHeadingTo', positive),
    trackingHeadingFrom: num(t, 'seed.type.trackingHeadingFrom'),
    trackingHeadingTo: num(t, 'seed.type.trackingHeadingTo'),
    typeRoles: chain(readNumberGroup(t, 'seed.type.roles'), (e) => steps(e, 'seed.type.roles')),
    headingFrom: num(t, 'seed.type.headingFrom'),
    spaceBase: dim(t, 'seed.space.base', 'rem'),
    maxStep: chain(maxStep, (m) =>
      Number.isInteger(m) && m >= 1 ? ok(m) : err(`seed.space.maxStep: ${m} is not a whole step`)
    ),
    spaceRoles: chain(
      chain(readNumberGroup(t, 'seed.space.roles'), (e) =>
        steps(e, 'seed.space.roles', maxStep.ok ? maxStep.value : undefined)
      ),
      (e) => {
        const missing = HOLDER_PADS.filter((p) => !e.some((x) => x.path === p));
        return missing.length > 0 ? err(`seed.space.roles: ${missing.join(', ')} missing`) : ok(e);
      }
    ),
    chip: dim(t, 'radius.chip', 'rem'),
    field: dim(t, 'radius.field', 'rem'),
    cText: num(t, 'contrast.text', ratio),
    cNonText: num(t, 'contrast.nonText', ratio),
    cLine: num(t, 'contrast.line', ratio),
    cWell: num(t, 'contrast.well', ratio),
    tap: dim(t, 'size.tap', 'rem'),
    dense: dim(t, 'size.control.dense', 'rem'),
    narrow: num(t, 'layout.measure.narrow', positive),
    fluidMin: dim(t, 'layout.viewport.fluidMin', 'rem'),
    fluidMax: dim(t, 'layout.viewport.fluidMax', 'rem'),
    outline: num(t, 'opacity.outline', share),
    tint: num(t, 'state.tint', share),
    alertTint: num(t, 'state.alertTint', share),
  });
  return map(r, (v) => ({
    color: { ink: v.ink, paper: v.paper, ground: v.ground, accent: v.accent, danger: v.danger },
    night: {
      groundL: v.groundL,
      inkL: v.inkL,
      hue: v.nightHue ?? v.ink[2],
      chroma: v.nightChroma ?? v.ink[1],
      inkHue: v.nightInkHue ?? v.nightHue ?? v.ink[2],
      inkChroma: v.nightInkChroma ?? v.nightChroma ?? v.ink[1],
    },
    hue: { reserve: v.hueReserve, minChroma: v.minChroma },
    shadow: {
      edge: { y: v.edgeY, blur: v.edgeBlur, alpha: v.edgeAlpha },
      lift: {
        y: v.liftY,
        ratio: v.liftRatio,
        blur: v.liftBlur,
        alpha: v.liftAlpha,
        fall: v.liftFall,
      },
    },
    type: {
      baseMin: v.baseMin,
      baseMax: v.baseMax,
      ratioMin: v.ratioMin,
      ratioMax: v.ratioMax,
      floor: v.floor,
      leadingText: v.leadingText,
      leadingControl: v.leadingControl,
      leadingHeadingFrom: v.leadingHeadingFrom,
      leadingHeadingTo: v.leadingHeadingTo,
      trackingHeadingFrom: v.trackingHeadingFrom,
      trackingHeadingTo: v.trackingHeadingTo,
      roles: v.typeRoles.map((e) => [e.path, e.value] as const),
      headingFrom: v.headingFrom,
    },
    space: {
      base: v.spaceBase,
      maxStep: v.maxStep,
      roles: Object.fromEntries(
        v.spaceRoles.map((e) => [e.path, { step: e.value, does: e.description }])
      ) as Seed['space']['roles'],
    },
    radius: { chip: v.chip, field: v.field },
    contrast: { text: v.cText, nonText: v.cNonText, line: v.cLine, well: v.cWell },
    size: { tap: v.tap, dense: v.dense },
    layout: { narrow: v.narrow, fluidMin: v.fluidMin, fluidMax: v.fluidMax },
    opacity: { outline: v.outline },
    state: { tint: v.tint, alertTint: v.alertTint },
  }));
};
