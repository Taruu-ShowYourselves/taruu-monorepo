/**
 * Colour maths for derive: OKLCH in, 8-bit sRGB hex out. Every check runs on the
 * 8-bit value a browser paints, so a solved contrast survives hex rounding.
 * colorjs.io carries CSS Color 4 gamut mapping and WCAG 2.1 contrast.
 */
import Color from 'colorjs.io';

import { err, ok, type Result } from './result.ts';

/** OKLCH lightness 0-1, chroma, hue in degrees. */
export type Oklch = readonly [l: number, c: number, h: number];

/** A painted colour: #rrggbb. */
export type Hex = string;

const clamp01 = (n: number): number => Math.min(1, Math.max(0, n));

/** The colour at an OKLCH point, mapped into sRGB (CSS Color 4) and rounded to 8 bits. */
export const paint = ([l, c, h]: Oklch): Hex =>
  new Color('oklch', [clamp01(l), Math.max(0, c), h])
    .toGamut({ space: 'srgb', method: 'css' })
    .to('srgb')
    .toString({ format: 'hex', collapse: false });

/** The OKLCH point of a painted colour; an achromatic hue reads as 0. */
export const oklchOf = (hex: Hex): Oklch => {
  const [l, c, h] = new Color(hex).to('oklch').coords;
  return [l ?? 0, c ?? 0, Number.isNaN(h) || h === null ? 0 : (h as number)];
};

export const lightnessOf = (hex: Hex): number => oklchOf(hex)[0];

/** Relative luminance of a painted colour, as colorjs.io's WCAG 2.1 contrast reads it; each hex once. */
const luminances = new Map<Hex, number>();
const luminanceOf = (hex: Hex): number => {
  const key = hex.toLowerCase();
  const known = luminances.get(key);
  if (known !== undefined) return known;
  const y = Math.max(0, new Color(key).luminance);
  luminances.set(key, y);
  return y;
};

/** WCAG 2.1 contrast ratio of two painted colours: (lighter + 0.05) / (darker + 0.05). */
export const contrast = (a: Hex, b: Hex): number => {
  const [ya, yb] = [luminanceOf(a), luminanceOf(b)];
  return (Math.max(ya, yb) + 0.05) / (Math.min(ya, yb) + 0.05);
};

/** The least contrast of `ink` over every ground it can stand on. */
export const leastContrast = (ink: Hex, grounds: readonly Hex[]): number =>
  Math.min(...grounds.map((g) => contrast(ink, g)));

/** The 8-bit sRGB channels of a painted colour. */
export const channels = (hex: Hex): readonly [number, number, number] => {
  const n = Number.parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

const hexOfChannels = (rgb: readonly number[]): Hex =>
  `#${rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;

/** `over` at `alpha` laid on `under`, composited in gamma sRGB as a browser does, then rounded. */
export const composite = (under: Hex, over: Hex, alpha: number): Hex => {
  const u = channels(under);
  const o = channels(over);
  return hexOfChannels(u.map((v, i) => (o[i] ?? 0) * alpha + v * (1 - alpha)));
};

/** The alpha a browser paints: an 8-bit share (k / 255), the nearest to `a`. */
export const paintedAlpha = (a: number): number =>
  Math.round(Math.min(1, Math.max(0, a)) * 255) / 255;

/** The least painted alpha at or above `a`: a solved minimum stays satisfied once painted. */
export const paintedAlphaAtLeast = (a: number): number =>
  Math.ceil(Math.min(1, Math.max(0, a)) * 255 - 1e-9) / 255;

/** sRGB components 0-1 of a painted colour, as DTCG stores them. */
export const componentsOf = (hex: Hex): readonly [number, number, number] => {
  const [r, g, b] = channels(hex);
  const round = (v: number): number => Math.round((v / 255) * 1e4) / 1e4;
  return [round(r), round(g), round(b)];
};

const STEPS = 40;

/**
 * Walk one hue's lightness. `softest`: from a lightness where `holds` is true, the
 * lightness nearest `toward` at which it still holds. `nearest`: from `from` (where it may
 * fail), the lightness nearest `from` at which it holds, moving toward `toward` (where it must hold).
 */
export const softest = (
  hueAt: (l: number) => Hex,
  from: number,
  toward: number,
  holds: (hex: Hex) => boolean
): Result<Hex> => {
  if (!holds(hueAt(from))) return err(`no lightness holds: even ${from.toFixed(3)} fails`);
  if (holds(hueAt(toward))) return ok(hueAt(toward));
  let [good, bad] = [from, toward];
  for (let i = 0; i < STEPS; i += 1) {
    const mid = (good + bad) / 2;
    if (holds(hueAt(mid))) good = mid;
    else bad = mid;
  }
  return ok(hueAt(good));
};

export const nearest = (
  hueAt: (l: number) => Hex,
  from: number,
  toward: number,
  holds: (hex: Hex) => boolean
): Result<Hex> => {
  if (holds(hueAt(from))) return ok(hueAt(from));
  if (!holds(hueAt(toward)))
    return err(`no lightness holds between ${from.toFixed(3)} and ${toward}`);
  let [bad, good] = [from, toward];
  for (let i = 0; i < STEPS; i += 1) {
    const mid = (good + bad) / 2;
    if (holds(hueAt(mid))) good = mid;
    else bad = mid;
  }
  return ok(hueAt(good));
};

/** The least share in [0, 1] at which `holds` turns true, `holds` rising with the share. */
export const leastShare = (holds: (share: number) => boolean): Result<number> => {
  if (!holds(1)) return err('no share holds, even 1');
  let [bad, good] = [0, 1];
  for (let i = 0; i < STEPS; i += 1) {
    const mid = (good + bad) / 2;
    if (holds(mid)) good = mid;
    else bad = mid;
  }
  return ok(good);
};

/** The darkest step of a hue that still paints as a tint, never pure black (reel 00). */
export const darkestTint = (hueAt: (l: number) => Hex): Hex => {
  let [black, tinted] = [0, 0.1];
  for (let i = 0; i < STEPS; i += 1) {
    const mid = (black + tinted) / 2;
    if (hueAt(mid) === '#000000') black = mid;
    else tinted = mid;
  }
  return hueAt(tinted);
};

/** A hue and chroma, painted at any lightness. */
export const hueOf =
  ([, c, h]: Oklch) =>
  (l: number): Hex =>
    paint([l, c, h]);
