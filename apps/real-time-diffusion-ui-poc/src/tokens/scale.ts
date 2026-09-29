/**
 * The canvas's type and space scales (docs/REAL_TIME_DIFFUSION_UI.md §4-§5):
 * the site's rules (ratio, steps, the 4 px spacing scale) anchored at the
 * model's ink floor instead of 16 px. Pure; every number is a token row or a
 * derivation from one.
 */

import { sizeAtStep, spacing, typeScale, typography, type TypeStep } from '@sync/design-tokens';
import { MODEL } from './model';

export type { TypeStep };

/** A font size, in model px, that prints its Hebrew ink at the floor. */
export const floorFontPx = (inkRatio: number): number => MODEL.inkFloor / inkRatio;

/**
 * The size at a step of the scale on the canvas, in model px: step 0 is the
 * floor font, each step `ratio` times the one below - the same rule as the CSS
 * `--text-*` table, at another base.
 */
export const fontAtStep = (step: TypeStep | number, inkRatio: number): number =>
  sizeAtStep(typeof step === 'number' ? step : typeScale.steps[step], floorFontPx(inkRatio));

/** The CSS rem: the base step's size on the site. */
const CSS_REM = typography.sizes.base;

/**
 * A spacing-scale row in model px: `space(4)` is 1 rem of the floor font, as
 * `--space-4` is 1 rem on the site, so a gap that reads as the site's on CSS
 * reads as the site's on the canvas.
 */
export const space = (row: keyof typeof spacing, inkRatio: number): number =>
  (spacing[row] / CSS_REM) * floorFontPx(inkRatio);

/** Line height for a step, in model px, from the site's leading table. */
export const leading = (
  fontPx: number,
  lineHeight: keyof typeof typography.lineHeights = 'normal'
): number => fontPx * typography.lineHeights[lineHeight];

/** A CSS `clamp(min, rem + vw, max)` in rem and vw, as the site's fluid sizes are written. */
export interface Fluid {
  readonly minRem: number;
  readonly rem?: number;
  readonly vw?: number;
  readonly vh?: number;
  readonly maxRem: number;
}

/**
 * A fluid size resolved for a viewport, in CSS px: the site's `clamp()` with
 * rem at the CSS rem and vw/vh at the viewport's CSS size. Scaled by the
 * theme's zoom it is the canvas's size.
 */
export const fluid = (
  { minRem, rem = 0, vw = 0, vh = 0, maxRem }: Fluid,
  viewport: { readonly width: number; readonly height: number }
): number => {
  const preferred = rem * CSS_REM + (vw / 100) * viewport.width + (vh / 100) * viewport.height;
  return Math.min(maxRem * CSS_REM, Math.max(minRem * CSS_REM, preferred));
};

export { CSS_REM };
