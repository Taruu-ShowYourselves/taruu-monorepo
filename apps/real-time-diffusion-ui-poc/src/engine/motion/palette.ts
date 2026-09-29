/**
 * Palette maps (docs/RTD_ANIMATION.md §4): how the presenter prints a
 * painted element in other colours. An element is painted in three colours
 * - its paper (`back`), its ink (`fore`) and its accent (the red of its
 * marks) - and every pixel is some mix of them plus what no mix explains
 * (the paper's grain, the encoder's noise). The map is the one affine map of
 * colour space that takes each of the three to its counterpart and leaves
 * what they do not span alone: with S the painted inks less the paper and D
 * the posed ones, A = D·S⁺ + (I − S·S⁺) and out = A·(c − back) + back′. The
 * same painted and posed palettes give the identity; a fade toward a paper
 * folds in. Colours are the texture's own, sRGB-encoded in [0, 1], where a
 * glyph's coverage mixes its ink and paper linearly. Pure.
 */

import type { Rgb } from './mix';

export interface Palette {
  readonly back: Rgb;
  readonly fore: Rgb;
  readonly accent: Rgb;
}

/** `out = m · c + b`: `m` column by column, `c` and `out` in [0, 1]. */
export interface Affine {
  readonly m: readonly number[];
  readonly b: readonly number[];
}

export const IDENTITY: Affine = { m: [1, 0, 0, 0, 1, 0, 0, 0, 1], b: [0, 0, 0] };

/** A code value's colour in [0, 1]. */
const unit = (c: Rgb): [number, number, number] => [c[0] / 255, c[1] / 255, c[2] / 255];
const less = (a: readonly number[], b: readonly number[]) => a.map((v, i) => v - (b[i] ?? 0));
const dot = (a: readonly number[], b: readonly number[]) =>
  a.reduce((sum, v, i) => sum + v * (b[i] ?? 0), 0);

/**
 * Below this share of its columns' lengths a Gram determinant is taken for
 * zero: two inks that differ by less than float noise span one direction.
 */
const DEGENERATE = 1e-9;

/** S⁺ as two rows (or one, or none) for the columns of S: the least-squares inverse. */
function pseudoInverse(s1: readonly number[], s2: readonly number[]): number[][] {
  const g11 = dot(s1, s1);
  const g12 = dot(s1, s2);
  const g22 = dot(s2, s2);
  const det = g11 * g22 - g12 * g12;
  if (det > DEGENERATE * g11 * g22) {
    // (SᵀS)⁻¹ Sᵀ
    const i11 = g22 / det;
    const i12 = -g12 / det;
    const i22 = g11 / det;
    return [
      s1.map((v, k) => i11 * v + i12 * (s2[k] ?? 0)),
      s1.map((v, k) => i12 * v + i22 * (s2[k] ?? 0)),
    ];
  }
  if (g11 > DEGENERATE) return [s1.map((v) => v / g11), [0, 0, 0]];
  return [
    [0, 0, 0],
    [0, 0, 0],
  ];
}

/** The map printing what is painted in `from` in `to`. */
export function paletteMap(from: Palette, to: Palette): Affine {
  const back = unit(from.back);
  const s1 = less(unit(from.fore), back);
  const s2 = less(unit(from.accent), back);
  const back2 = unit(to.back);
  const d1 = less(unit(to.fore), back2);
  const d2 = less(unit(to.accent), back2);
  const [p1 = [0, 0, 0], p2 = [0, 0, 0]] = pseudoInverse(s1, s2);
  // A[r][c] = D[r]·P[c] + I[r][c] − S[r]·P[c], with D, S as two columns and P as two rows.
  const at = (r: number, c: number) =>
    (d1[r] ?? 0) * (p1[c] ?? 0) +
    (d2[r] ?? 0) * (p2[c] ?? 0) +
    (r === c ? 1 : 0) -
    (s1[r] ?? 0) * (p1[c] ?? 0) -
    (s2[r] ?? 0) * (p2[c] ?? 0);
  const m = [0, 1, 2].flatMap((c) => [0, 1, 2].map((r) => at(r, c)));
  const b = [0, 1, 2].map(
    (r) => (back2[r] ?? 0) - [0, 1, 2].reduce((sum, c) => sum + at(r, c) * (back[c] ?? 0), 0)
  );
  return { m, b };
}

/** The map then faded toward `paper` (the site's `opacity`): 1 is the map, 0 the paper. */
export function faded(map: Affine, opacity: number, paper: Rgb): Affine {
  const p = unit(paper);
  return {
    m: map.m.map((v) => v * opacity),
    b: map.b.map((v, r) => v * opacity + (1 - opacity) * (p[r] ?? 0)),
  };
}

/** A colour through a map, in code values. */
export function mapped(map: Affine, colour: Rgb): Rgb {
  const c = unit(colour);
  const out = [0, 1, 2].map(
    (r) =>
      (map.b[r] ?? 0) + [0, 1, 2].reduce((sum, k) => sum + (map.m[k * 3 + r] ?? 0) * (c[k] ?? 0), 0)
  );
  return [(out[0] ?? 0) * 255, (out[1] ?? 0) * 255, (out[2] ?? 0) * 255];
}
