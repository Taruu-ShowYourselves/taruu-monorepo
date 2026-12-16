/**
 * Shadows show height (reel 00): two layers in the ink's hue. Higher surfaces fall further
 * and softer at the same or a lower alpha; by night the alpha is 0 and lightness tells height.
 */
import type { Seed } from './seed.ts';

/** Heights that cast a shadow, lowest first; n is the index (zero-based). */
export const HEIGHTS = ['cell', 'raised', 'float', 'top'] as const;
export type Height = (typeof HEIGHTS)[number];

export interface Layer {
  readonly y: number;
  readonly blur: number;
  readonly alpha: number;
}

const round = (n: number): number => Math.round(n * 100) / 100;
const roundAlpha = (n: number): number => Math.round(n * 1e4) / 1e4;

/** [edge, lift] at height n: lift y = y0 * ratio^n, blur = y * blurPerY, alpha = a0 * fall^n. */
export const layersAt = (s: Seed, n: number): readonly [Layer, Layer] => {
  const { edge, lift } = s.shadow;
  const y = lift.y * lift.ratio ** n;
  return [
    { y: edge.y, blur: edge.blur, alpha: edge.alpha },
    { y: round(y), blur: round(y * lift.blur), alpha: roundAlpha(lift.alpha * lift.fall ** n) },
  ];
};

export const shadowLadder = (s: Seed): Readonly<Record<Height, readonly [Layer, Layer]>> =>
  Object.fromEntries(HEIGHTS.map((h, n) => [h, layersAt(s, n)])) as Record<
    Height,
    readonly [Layer, Layer]
  >;
