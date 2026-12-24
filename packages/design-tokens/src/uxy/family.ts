/**
 * The canvas token sheet's colour rules (docs/DESIGN_TOKENS.md §11.6), reproduced exactly as the
 * sheet's own generator paints them: a band a family lacks is painted at the band's lightness in
 * the family's chroma and hue, the chroma shrunk by 5 % steps until the colour fits sRGB; a tint
 * is the family mixed into a ground in OKLab, opaque. The arithmetic is plain OKLab (oklab.ts),
 * not colorjs.io's gamut mapper: a different mapper paints a different hex, and the contract test
 * (taruu-canvas.contract.test.ts) holds the product to the sheet's.
 */
import type { Hex } from './color.ts';
import { encode, linearOf, linearOfOklab, oklabOfLinear, type Triple } from './oklab.ts';

/** OKLab lightness, chroma and hue (degrees, [0, 360)) as the sheet reads a painted colour. */
export type SheetLch = readonly [l: number, c: number, h: number];

const RAD = Math.PI / 180;
const DEG = 180 / Math.PI;

/** A linear channel this far outside [0, 1] still counts as inside sRGB (then clips). */
const GAMUT_TOLERANCE = 0.001;
/** Each step keeps this share of the chroma, for at most SHRINK_STEPS paints. */
const SHRINK = 0.95;
const SHRINK_STEPS = 40;

/** Half to even on an exact tie, as the sheet's generator rounds a channel. */
const roundHalfEven = (x: number): number => {
  const floor = Math.floor(x);
  const rest = x - floor;
  if (rest !== 0.5) return rest > 0.5 ? floor + 1 : floor;
  return floor % 2 === 0 ? floor : floor + 1;
};

const hexOfLinear = (rgb: Triple): Hex =>
  `#${rgb
    .map((v) =>
      roundHalfEven(encode(v) * 255)
        .toString(16)
        .padStart(2, '0')
    )
    .join('')}`;

const inGamut = (v: number): boolean => v >= -GAMUT_TOLERANCE && v <= 1 + GAMUT_TOLERANCE;

const polar = (a: number, b: number): readonly [number, number] => [
  Math.hypot(a, b),
  (Math.atan2(b, a) * DEG + 360) % 360,
];

/** A painted colour's lightness, chroma and hue. */
export const sheetLch = (hex: Hex): SheetLch => {
  const [l, a, b] = oklabOfLinear(linearOf(hex));
  return [l, ...polar(a, b)];
};

/** The colour at a lightness, chroma and hue: the chroma shrinks in 5 % steps until it fits sRGB. */
export const sheetPaint = ([l, c, h]: SheetLch): Hex => {
  const fit = (chroma: number, left: number): Triple => {
    const rgb = linearOfOklab([l, chroma * Math.cos(h * RAD), chroma * Math.sin(h * RAD)]);
    return left <= 1 || rgb.every(inGamut) ? rgb : fit(chroma * SHRINK, left - 1);
  };
  return hexOfLinear(fit(c, SHRINK_STEPS));
};

/** `over` mixed into `under` at `share` of `over`, in OKLab: an opaque tint. */
export const mixOklab = (over: Hex, under: Hex, share: number): Hex => {
  const lab = (hex: Hex): Triple => {
    const [l, c, h] = sheetLch(hex);
    return [l, c * Math.cos(h * RAD), c * Math.sin(h * RAD)];
  };
  const [p, q] = [lab(over), lab(under)];
  const [l, a, b] = p.map(
    (x, i) => x * share + (q[i] as number) * (1 - share)
  ) as unknown as Triple;
  return sheetPaint([l, ...polar(a, b)]);
};

/** The lightness of each band a family is painted in. */
export interface Bands {
  readonly text: number;
  readonly bright: number;
}

/** A family as authored: at least one band; the other is derived. */
export interface AuthoredBands {
  readonly text: Hex | null;
  readonly bright: Hex | null;
}

export interface FamilyBands {
  readonly text: Hex;
  readonly bright: Hex;
  /** Which band derive painted, the other being the owner's. */
  readonly derived: 'text' | 'bright' | null;
}

/**
 * Both bands of a family: the owner's colours exactly as given; a band the owner did not give is
 * the band's lightness in the given colour's chroma and hue (shrunk into sRGB).
 */
export const familyBands = (f: AuthoredBands, bands: Bands): FamilyBands => {
  const given = (f.text ?? f.bright) as Hex;
  const [, c, h] = sheetLch(given);
  return {
    text: f.text ?? sheetPaint([bands.text, c, h]),
    bright: f.bright ?? sheetPaint([bands.bright, c, h]),
    derived: f.text === null ? 'text' : f.bright === null ? 'bright' : null,
  };
};
