/**
 * The canvas theme (docs/REAL_TIME_DIFFUSION_UI.md §4): the site's tokens
 * read at `zoom`, for one locale. Every size a component uses comes through
 * here; the theme is pure and built once per boot from the measured ink ratio.
 */

import type { Direction, FontSpec } from '../text';
import {
  fontAtStep,
  floorFontPx,
  leading,
  MODEL,
  press,
  space,
  spacing,
  typeScale,
  typography,
  type TypeStep,
} from '../tokens';

export type Locale = 'he' | 'en';
export type FontRole = keyof typeof press.fonts;
export type Breakpoint = 'base' | 'sm' | 'md' | 'lg' | 'xl';

/** The site's breakpoints, CSS px (apps/web tailwind defaults). */
export const BREAKPOINTS = { sm: 640, md: 768, lg: 1024, xl: 1280 } as const;

/** The site's measure for running text, in ems (`max-w-[65ch]`). */
const MEASURE_EM = 65 / 2;

/**
 * A face's `ch` - the advance of "0" - in ems, per role. The default is the
 * table measurer's half em; the runtime measures each face at boot.
 */
export type ChEms = Readonly<Record<FontRole, number>>;
const HALF_EM = 0.5;
export const TABLE_CH: ChEms = { display: HALF_EM, body: HALF_EM, meta: HALF_EM };

export interface Theme {
  readonly locale: Locale;
  readonly direction: Direction;
  /** Model px per site CSS px. */
  readonly zoom: number;
  /** The font size at the floor, model px. */
  readonly floor: number;
  /** A font at a step: the role's face at the role's weight, or the weight named. */
  font(step: TypeStep | number, role?: FontRole, weight?: number): FontSpec;
  /** A font at a CSS px size the site sets outside its scale (a fluid clamp), at `zoom`, never under the floor. */
  fontPx(cssPx: number, role?: FontRole, weight?: number): FontSpec;
  /** Line pitch for a font, from the site's leading table. */
  lineHeight(font: FontSpec, key?: keyof typeof typography.lineHeights): number;
  /** A spacing row, model px. */
  space(row: keyof typeof spacing): number;
  rule(kind: keyof typeof press.rules): number;
  radius(kind: keyof typeof press.radii): number;
  /** The page's container width, model px. */
  readonly container: number;
  /** Running text's measure at a step, model px. */
  measure(step: TypeStep | number): number;
  /** A CSS `ch` count in a font: `count` advances of "0", model px. */
  ch(font: FontSpec, count: number): number;
  /** The site's breakpoint a frame width falls in, by effective width. */
  breakpoint(frameWidth: number): Breakpoint;
}

export function theme(locale: Locale, inkRatio: number, chEms: ChEms = TABLE_CH): Theme {
  const floor = floorFontPx(inkRatio);
  const zoom = floor / typeScale.base;
  // The meta face falls back to the body face: the canvas carries two font files.
  const family = (role: FontRole) =>
    role === 'meta' ? `${press.fonts.meta}, ${press.fonts.body}` : press.fonts[role];
  const font = (step: TypeStep | number, role: FontRole = 'body', weight?: number): FontSpec => ({
    family: family(role),
    weight: weight ?? MODEL.weights[role],
    // Steps under the base clamp to the floor, as the site clamps its smallest print.
    sizePx: Math.max(floor, fontAtStep(step, inkRatio)),
  });
  const roleOf = (spec: FontSpec): FontRole =>
    spec.family === family('display')
      ? 'display'
      : spec.family === family('meta')
        ? 'meta'
        : 'body';
  const fontPx = (cssPx: number, role: FontRole = 'body', weight?: number): FontSpec => ({
    family: family(role),
    weight: weight ?? MODEL.weights[role],
    sizePx: Math.max(floor, cssPx * zoom),
  });
  return {
    locale,
    direction: locale === 'he' ? 'rtl' : 'ltr',
    zoom,
    floor,
    font,
    fontPx,
    lineHeight: (spec, key = 'normal') => leading(spec.sizePx, key),
    space: (row) => space(row, inkRatio),
    rule: (kind) => press.rules[kind] * zoom,
    radius: (kind) => press.radii[kind] * zoom,
    container: press.container * zoom,
    measure: (step) => font(step).sizePx * MEASURE_EM,
    ch: (spec, count) => chEms[roleOf(spec)] * spec.sizePx * count,
    breakpoint: (frameWidth) => {
      const effective = frameWidth / zoom;
      if (effective >= BREAKPOINTS.xl) return 'xl';
      if (effective >= BREAKPOINTS.lg) return 'lg';
      if (effective >= BREAKPOINTS.md) return 'md';
      if (effective >= BREAKPOINTS.sm) return 'sm';
      return 'base';
    },
  };
}
