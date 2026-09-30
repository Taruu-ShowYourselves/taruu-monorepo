/**
 * CIELAB lightness as the service's `restyle.lightness` computes it: 8-bit
 * sRGB → linear light by table, luminance (D65 Y row), L scaled to 0–255.
 * Every step rounds to float32 as numpy does, and roots are the contract's
 * (sums and products alone), so the local print and the service agree on
 * which side of a threshold a pixel falls.
 */

const f32 = Math.fround;

/** The sRGB → XYZ matrix's Y row (sRGB, D65) - IEC 61966-2-1. */
export const LUMINANCE_ROW = [f32(0.2126729), f32(0.7151522), f32(0.072175)] as const;

const EPSILON = f32((6 / 29) ** 3);
const SLOPE = f32(3 * (6 / 29) ** 2);
const TO_SLOPE = f32(1 / (3 * (6 / 29) ** 2));
const OFFSET = f32(4 / 29);

/*
 * Roots by +, - and x alone (the service's `contract.inverse_root`): a GPU's
 * pow, sqrt and division differ between devices, a float32 sum or product
 * does not. A Newton iteration for x ** (-1/n), seeded from the float's bits.
 */

/** 1.0f: the exponent bias in place, an empty mantissa. */
const ONE_BITS = 127 << 23;
/** Reading a float's bits as its log2 is low by at most this: max of log2(1 + m) - m. */
const LOG_LINEAR_ERROR = Math.log2(1 / Math.LN2) - (1 / Math.LN2 - 1);

/** Steps from the bit seed's worst error to below float32's half ulp. */
function newtonSteps(degree: number): number {
  let error = 2 ** ((1 + 1 / degree) * LOG_LINEAR_ERROR) - 1;
  let steps = 0;
  while (Math.abs(error) >= 2 ** -24) {
    error = ((1 + error) * (degree + 1 - (1 + error) ** degree)) / degree - 1;
    steps += 1;
  }
  return steps;
}

export const ROOT_STEPS = { 2: newtonSteps(2), 3: newtonSteps(3) } as const;

const bits = new DataView(new ArrayBuffer(4));
const bitsOf = (value: number): number => {
  bits.setFloat32(0, value);
  return bits.getInt32(0);
};
const floatOf = (word: number): number => {
  bits.setInt32(0, word);
  return bits.getFloat32(0);
};

/** The seed's integer: ((degree + 1) * ONE) // degree, as the shader inlines it. */
export const rootSeedOf = (degree: 2 | 3): number => Math.floor(((degree + 1) * ONE_BITS) / degree);

/** x ** (-1/degree) for positive normal float32 x. */
export function inverseRoot(x: number, degree: 2 | 3): number {
  let y = floatOf(rootSeedOf(degree) - Math.floor(bitsOf(x) / degree));
  const grow = degree + 1;
  const share = f32(1 / degree);
  for (let step = 0; step < ROOT_STEPS[degree]; step += 1) {
    let power = y;
    for (let k = 1; k < degree; k += 1) power = f32(power * y);
    y = f32(y * f32(f32(grow - f32(x * power)) * share));
  }
  return y;
}

/** x ** (1/3) for positive normal float32 x. */
export const cubeRoot = (x: number): number => {
  const y = inverseRoot(x, 3);
  return f32(f32(x * y) * y);
};

/** The smallest normal float32: below it a square's root is 0. */
const TINY = 2 ** -126;

/** The square root of a sum of squares. */
export const lengthOf = (square: number): number =>
  square >= TINY ? f32(square * inverseRoot(square, 2)) : 0;
/** L's 0–100 scale → 0–255. */
export const L_SCALE = 255 / 100;

/** 8-bit sRGB → linear light: computed in float64, rounded once to float32 - as the service does. */
export const SRGB_LINEAR: Float32Array = Float32Array.from({ length: 256 }, (_, byte) => {
  const srgb = byte / 255;
  return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
});

/** A byte's linear light: the table's entry; nought past it. */
const linear = (byte: number): number => SRGB_LINEAR[byte] ?? 0;

const labF = (t: number): number =>
  t > EPSILON ? cubeRoot(t) : f32(f32(t * TO_SLOPE) + OFFSET);

/** L (0–255) of one 8-bit sRGB pixel. */
export function lightnessOf(r: number, g: number, b: number): number {
  const [yr, yg, yb] = LUMINANCE_ROW;
  const y = f32(
    f32(f32(linear(r) * yr) + f32(linear(g) * yg)) + f32(linear(b) * yb)
  );
  return f32(f32(f32(116 * labF(y)) - 16) * f32(L_SCALE));
}

/*
 * Full CIELAB, as the service's `restyle.lab_of` / `rgb_of` compute it for the
 * blend print (§3a, phase C): elementwise float32 steps in a fixed order, and
 * divisions by constants as products with float32 reciprocals.
 */

/** sRGB (D65) → XYZ, rows. */
export const RGB_TO_XYZ = [
  [f32(0.4124564), f32(0.3575761), f32(0.1804375)],
  LUMINANCE_ROW,
  [f32(0.0193339), f32(0.119192), f32(0.9503041)],
] as const;

type Row = readonly [number, number, number];
type Matrix = readonly [Row, Row, Row];

/** The inverse of the float32 matrix, in float64 (cofactors), rounded once. */
function inverseOf(m: Matrix): Matrix {
  const [[a, b, c], [d, e, g], [h, i, k]] = m;
  const det = a * (e * k - g * i) - b * (d * k - g * h) + c * (d * i - e * h);
  const rows: Matrix = [
    [e * k - g * i, c * i - b * k, b * g - c * e],
    [g * h - d * k, a * k - c * h, c * d - a * g],
    [d * i - e * h, b * h - a * i, a * e - b * d],
  ];
  const rounded = (row: Row): Row => [f32(row[0] / det), f32(row[1] / det), f32(row[2] / det)];
  return [rounded(rows[0]), rounded(rows[1]), rounded(rows[2])];
}

export const XYZ_TO_RGB = inverseOf(RGB_TO_XYZ);
/** The white point: each row's sum, float64 of the float32 entries, rounded once. */
const whiteOf = (row: Row): number => f32(row[0] + row[1] + row[2]);
export const WHITE: Row = [whiteOf(RGB_TO_XYZ[0]), whiteOf(RGB_TO_XYZ[1]), whiteOf(RGB_TO_XYZ[2])];
export const TO_WHITE: Row = [f32(1 / WHITE[0]), f32(1 / WHITE[1]), f32(1 / WHITE[2])];

const F_BREAK = f32(6 / 29);
const TO_L = f32(1 / L_SCALE);
const TO_F = f32(1 / 116);
const TO_A = f32(1 / 500);
const TO_B = f32(1 / 200);

const row = (r: number, g: number, b: number, m: Row) =>
  f32(f32(f32(r * m[0]) + f32(g * m[1])) + f32(b * m[2]));

const labFInverse = (f: number): number =>
  f > F_BREAK ? f32(f32(f * f) * f) : f32(f32(f - OFFSET) * SLOPE);

export type Lab = readonly [number, number, number];

/** L (0–255) and signed a, b of one 8-bit sRGB pixel. */
export function labOf(r: number, g: number, b: number): Lab {
  const lr = linear(r);
  const lg = linear(g);
  const lb = linear(b);
  const fx = labF(f32(row(lr, lg, lb, RGB_TO_XYZ[0]) * TO_WHITE[0]));
  const fy = labF(f32(row(lr, lg, lb, RGB_TO_XYZ[1]) * TO_WHITE[1]));
  const fz = labF(f32(row(lr, lg, lb, RGB_TO_XYZ[2]) * TO_WHITE[2]));
  return [
    f32(f32(f32(116 * fy) - 16) * f32(L_SCALE)),
    f32(500 * f32(fx - fy)),
    f32(200 * f32(fy - fz)),
  ];
}

/**
 * Linear light → 8-bit sRGB by table: byte b's upper edge is the linear value
 * of sRGB (b + 1/2) / 255, float64 rounded once. A value encodes to the number
 * of edges strictly below it - the service's `contract.encode`.
 */
export const ENCODE_EDGES: Float32Array = Float32Array.from({ length: 255 }, (_, byte) => {
  const srgb = (byte + 0.5) / 255;
  return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
});

export function encodeLinear(value: number): number {
  let low = 0;
  let high = ENCODE_EDGES.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if ((ENCODE_EDGES[middle] ?? Infinity) < value) low = middle + 1;
    else high = middle;
  }
  return low;
}

/** `labOf`'s inverse, to 8-bit sRGB through the encode table. */
export function rgbOfLab(lab: Lab): [number, number, number] {
  const fy = f32(f32(f32(lab[0] * TO_L) + 16) * TO_F);
  const fx = f32(fy + f32(lab[1] * TO_A));
  const fz = f32(fy - f32(lab[2] * TO_B));
  const x = f32(labFInverse(fx) * WHITE[0]);
  const y = f32(labFInverse(fy) * WHITE[1]);
  const z = f32(labFInverse(fz) * WHITE[2]);
  const channel = (m: Row) => encodeLinear(Math.min(1, Math.max(0, row(x, y, z, m))));
  return [channel(XYZ_TO_RGB[0]), channel(XYZ_TO_RGB[1]), channel(XYZ_TO_RGB[2])];
}
