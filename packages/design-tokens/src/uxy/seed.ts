/** The typed inputs derive reads from a seed tree (uxy/seed.tokens.json, merged with a product seed). */
import type { Oklch } from './color';
import { readDimension, readNumber, readOklch, type Tree } from './dtcg';
import { all, map, type Result } from './result';

export interface Seed {
  readonly color: {
    readonly ink: Oklch;
    readonly paper: Oklch;
    readonly ground: Oklch;
    readonly accent: Oklch;
    readonly danger: Oklch;
  };
  readonly night: { readonly groundL: number; readonly inkL: number };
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
  };
  readonly space: { readonly base: number };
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

/** Read every input; a missing or mistyped one is reported, all at once. */
export const readSeed = (t: Tree): Result<Seed, readonly string[]> => {
  const r = all({
    ink: readOklch(t, 'seed.color.ink'),
    paper: readOklch(t, 'seed.color.paper'),
    ground: readOklch(t, 'seed.color.ground'),
    accent: readOklch(t, 'seed.color.accent'),
    danger: readOklch(t, 'seed.color.danger'),
    groundL: readNumber(t, 'seed.night.groundL'),
    inkL: readNumber(t, 'seed.night.inkL'),
    edgeY: readDimension(t, 'seed.shadow.edge.y', 'px'),
    edgeBlur: readDimension(t, 'seed.shadow.edge.blur', 'px'),
    edgeAlpha: readNumber(t, 'seed.shadow.edge.alpha'),
    liftY: readDimension(t, 'seed.shadow.lift.y', 'px'),
    liftRatio: readNumber(t, 'seed.shadow.lift.ratio'),
    liftBlur: readNumber(t, 'seed.shadow.lift.blur'),
    liftAlpha: readNumber(t, 'seed.shadow.lift.alpha'),
    liftFall: readNumber(t, 'seed.shadow.lift.fall'),
    baseMin: readDimension(t, 'seed.type.baseMin', 'rem'),
    baseMax: readDimension(t, 'seed.type.baseMax', 'rem'),
    ratioMin: readNumber(t, 'seed.type.ratioMin'),
    ratioMax: readNumber(t, 'seed.type.ratioMax'),
    floor: readDimension(t, 'seed.type.floor', 'rem'),
    leadingText: readNumber(t, 'seed.type.leadingText'),
    leadingControl: readNumber(t, 'seed.type.leadingControl'),
    leadingHeadingFrom: readNumber(t, 'seed.type.leadingHeadingFrom'),
    leadingHeadingTo: readNumber(t, 'seed.type.leadingHeadingTo'),
    trackingHeadingFrom: readNumber(t, 'seed.type.trackingHeadingFrom'),
    trackingHeadingTo: readNumber(t, 'seed.type.trackingHeadingTo'),
    spaceBase: readDimension(t, 'seed.space.base', 'rem'),
    chip: readDimension(t, 'radius.chip', 'rem'),
    field: readDimension(t, 'radius.field', 'rem'),
    cText: readNumber(t, 'contrast.text'),
    cNonText: readNumber(t, 'contrast.nonText'),
    cLine: readNumber(t, 'contrast.line'),
    cWell: readNumber(t, 'contrast.well'),
    tap: readDimension(t, 'size.tap', 'rem'),
    dense: readDimension(t, 'size.control.dense', 'rem'),
    narrow: readNumber(t, 'layout.measure.narrow'),
    fluidMin: readDimension(t, 'layout.viewport.fluidMin', 'rem'),
    fluidMax: readDimension(t, 'layout.viewport.fluidMax', 'rem'),
    outline: readNumber(t, 'opacity.outline'),
    tint: readNumber(t, 'state.tint'),
    alertTint: readNumber(t, 'state.alertTint'),
  });
  return map(r, (v) => ({
    color: { ink: v.ink, paper: v.paper, ground: v.ground, accent: v.accent, danger: v.danger },
    night: { groundL: v.groundL, inkL: v.inkL },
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
    },
    space: { base: v.spaceBase },
    radius: { chip: v.chip, field: v.field },
    contrast: { text: v.cText, nonText: v.cNonText, line: v.cLine, well: v.cWell },
    size: { tap: v.tap, dense: v.dense },
    layout: { narrow: v.narrow, fluidMin: v.fluidMin, fluidMax: v.fluidMax },
    opacity: { outline: v.outline },
    state: { tint: v.tint, alertTint: v.alertTint },
  }));
};
