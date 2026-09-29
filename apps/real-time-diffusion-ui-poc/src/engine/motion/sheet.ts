/**
 * A choice's motion sheet (docs/RTD_ANIMATION.md §4): its pose in each state,
 * derived once from what its component declares - the state sheet's rows
 * (RTD_ENGINES §2) and its press - over the palette it is painted in. A
 * `fill` row prints the box in that ink with its glyphs and marks to the
 * knockout's paper; an `ink` row prints the label in that ink; a row of
 * underlines and edges alone poses nothing (the painted variant brings
 * them). A press starts from the hover (the site's `:active` wins the
 * cascade over its `:hover`): its fill, and its move down by a rule or its
 * scale. Pure.
 */

import type { press as tokens } from '@sync/design-tokens';
import { stateRow, type Hover, type Press, type StateInk, type StateSheet } from '../../components';
import type { Rgb } from './mix';
import type { Palette } from './palette';
import { restPose, type Pose } from './pose';

/** What a sheet resolves its declarations through: the inks' colours and the rules' widths, model px. */
export interface Resolve {
  readonly ink: (ink: StateInk) => Rgb;
  readonly rule: (kind: keyof typeof tokens.rules) => number;
}

/** A choice as the sheet reads it: its declarations and the palette it rests in. */
export interface Declared {
  readonly states: StateSheet | null;
  readonly press: Press | null;
  readonly palette: Palette;
  /** The paper a knockout's glyphs print as. */
  readonly knockout: Rgb;
}

export interface MotionSheet {
  readonly rest: Pose;
  readonly hover: Pose | null;
  readonly focus: Pose | null;
  readonly press: Pose | null;
}

/** The palette a row prints over `rest`. */
export function paletteOfRow(
  row: Pick<Hover, 'fill' | 'ink'> | undefined,
  declared: Declared,
  resolve: Resolve
): Palette {
  const { palette, knockout } = declared;
  if (row?.fill) return { back: resolve.ink(row.fill.ink), fore: knockout, accent: knockout };
  if (row?.ink) return { ...palette, fore: resolve.ink(row.ink) };
  return palette;
}

const posed = (rest: Pose, row: Hover | undefined, declared: Declared, resolve: Resolve) =>
  row?.fill || row?.ink ? { ...rest, ...paletteOfRow(row, declared, resolve) } : null;

export function motionSheet(declared: Declared, resolve: Resolve): MotionSheet {
  const rest = restPose(declared.palette);
  const hover = posed(rest, declared.states?.hover, declared, resolve);
  const focus = posed(rest, stateRow(declared.states ?? undefined, 'focus'), declared, resolve);
  const row = declared.press;
  if (!row) return { rest, hover, focus, press: null };
  const from = hover ?? rest;
  const move = row.move;
  return {
    rest,
    hover,
    focus,
    press: {
      ...from,
      ...(row.fill ? paletteOfRow(row, declared, resolve) : {}),
      ...(move && 'rule' in move ? { y: resolve.rule(move.rule) } : {}),
      ...(move && 'scale' in move ? { scale: move.scale } : {}),
    },
  };
}
