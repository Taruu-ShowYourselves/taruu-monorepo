/**
 * OKLab (Ottosson 2020) on painted sRGB, both ways, as plain arithmetic. The colour-vision model
 * reads differences in it (cvd.ts) and the canvas's family rules mix and paint in it (family.ts):
 * those rules are calibrated to exactly these constants, so they live here once, not in colorjs.io.
 */
import { channels, type Hex } from './color.ts';

export type Triple = readonly [number, number, number];

/** sRGB transfer, decoded: an 8-bit channel to linear light. */
export const decode = (v: number): number => {
  const c = v / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};

/** sRGB transfer, encoded: linear light, clipped to [0, 1], to a gamma value in [0, 1]. */
export const encode = (v: number): number => {
  const c = Math.min(1, Math.max(0, v));
  return c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055;
};

/** A painted colour in linear-light sRGB. */
export const linearOf = (hex: Hex): Triple => {
  const [r, g, b] = channels(hex);
  return [decode(r), decode(g), decode(b)];
};

/** OKLab from linear-light sRGB. */
export const oklabOfLinear = ([r, g, b]: Triple): Triple => {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
};

/** Linear-light sRGB from OKLab, unclipped: a colour outside sRGB has a channel outside [0, 1]. */
export const linearOfOklab = ([L, a, b]: Triple): Triple => {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
};
