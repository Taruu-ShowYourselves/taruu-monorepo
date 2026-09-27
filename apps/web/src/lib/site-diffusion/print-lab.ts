/**
 * CIELAB lightness as the service's `restyle.lightness` computes it: 8-bit
 * sRGB → linear light by table, luminance (D65 Y row), L scaled to 0–255.
 * Every step rounds to float32 as numpy does, so the local print and the
 * service agree on which side of a threshold a pixel falls.
 */

const f32 = Math.fround;

/** The sRGB → XYZ matrix's Y row (sRGB, D65) - IEC 61966-2-1. */
export const LUMINANCE_ROW = [f32(0.2126729), f32(0.7151522), f32(0.072175)] as const;

const EPSILON = f32((6 / 29) ** 3);
const SLOPE = f32(3 * (6 / 29) ** 2);
const OFFSET = f32(4 / 29);
/** L's 0–100 scale → 0–255. */
export const L_SCALE = 255 / 100;

/** 8-bit sRGB → linear light: computed in float64, rounded once to float32 - as the service does. */
export const SRGB_LINEAR: Float32Array = Float32Array.from({ length: 256 }, (_, byte) => {
  const srgb = byte / 255;
  return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
});

const labF = (t: number): number =>
  t > EPSILON ? f32(Math.cbrt(t)) : f32(f32(t / SLOPE) + OFFSET);

/** L (0–255) of one 8-bit sRGB pixel. */
export function lightnessOf(r: number, g: number, b: number): number {
  const [yr, yg, yb] = LUMINANCE_ROW;
  const y = f32(
    f32(f32(SRGB_LINEAR[r] * yr) + f32(SRGB_LINEAR[g] * yg)) + f32(SRGB_LINEAR[b] * yb)
  );
  return f32(f32(f32(116 * labF(y)) - 16) * f32(L_SCALE));
}
