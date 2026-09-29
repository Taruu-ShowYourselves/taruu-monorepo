/**
 * How a value moves between two (docs/RTD_ANIMATION.md §4): numbers
 * linearly; colours in OKLab, a perceptual space, so a fade from ink to red
 * passes through no muddy middle (CSS Color 4's default interpolation
 * space for gradients and `color-mix`); records key by key. Pure.
 */

export type Mix<T> = (from: T, to: T, t: number) => T;

export const mixNumber: Mix<number> = (from, to, t) => from + (to - from) * t;

/** A record of numbers, mixed key by key over the keys of `to`. */
export const mixRecord =
  <K extends string>(): Mix<Readonly<Record<K, number>>> =>
  (from, to, t) => {
    const out = {} as Record<K, number>;
    for (const key of Object.keys(to) as K[]) out[key] = mixNumber(from[key], to[key], t);
    return out;
  };

export type Rgb = readonly [number, number, number];

const toLinear = (c: number) => {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
};
const fromLinear = (v: number) => {
  const c = v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055;
  return Math.round(Math.max(0, Math.min(1, c)) * 255);
};

/** sRGB (0-255) to OKLab (Ottosson, 2020). */
export function oklabOf([r, g, b]: Rgb): Rgb {
  const lr = toLinear(r);
  const lg = toLinear(g);
  const lb = toLinear(b);
  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

/** OKLab to sRGB (0-255), clamped to the gamut. */
export function rgbOf([L, a, b]: Rgb): Rgb {
  const l = Math.pow(L + 0.3963377774 * a + 0.2158037573 * b, 3);
  const m = Math.pow(L - 0.1055613458 * a - 0.0638541728 * b, 3);
  const s = Math.pow(L - 0.0894841775 * a - 1.291485548 * b, 3);
  return [
    fromLinear(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    fromLinear(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    fromLinear(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
  ];
}

/** Two sRGB colours mixed in OKLab. */
export const mixColour: Mix<Rgb> = (from, to, t) => {
  const a = oklabOf(from);
  const b = oklabOf(to);
  return rgbOf([mixNumber(a[0], b[0], t), mixNumber(a[1], b[1], t), mixNumber(a[2], b[2], t)]);
};

const HEX = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i;

/** `#rrggbb` as sRGB; null for anything else. */
export function rgbOfHex(hex: string): Rgb | null {
  const match = HEX.exec(hex.trim());
  if (!match) return null;
  return [
    parseInt(match[1] ?? '0', 16),
    parseInt(match[2] ?? '0', 16),
    parseInt(match[3] ?? '0', 16),
  ];
}
