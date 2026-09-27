/**
 * The blend print on the CPU (docs/SITE_DIFFUSION.md §3a, phase C): the
 * service's `restyle.blend_planes`, stage for stage - the page with the
 * model's material laid over it everywhere but the page's own marks. The
 * reference the GPU print's blend passes (`print-gl.ts`) mirror, checked
 * against the service's planes (`__fixtures__/print-goldens.json`).
 *
 * Marks, the core and the feather are integers (`contract.marks`,
 * `contract.protection`); colour is CIELAB in float32 (`print-lab.ts`).
 */

import { inverseRoot, labOf, lengthOf, rgbOfLab, SRGB_LINEAR, type Lab } from './print-lab';
import { upscaleBilinear } from './print-upscale';

const f32 = Math.fround;

/**
 * The least contrast a meaningful mark keeps against what is next to it: WCAG
 * 2.x success criterion 1.4.11 (non-text contrast). The contract's constant.
 */
export const MARK_CONTRAST = 3;
/** WCAG's contrast ratio adds this to both relative luminances. */
const FLARE = 0.05;

/** ITU-R 601 luma of an 8-bit pixel, in integers exactly as Pillow's L conversion. */
export const lumaOf = (r: number, g: number, b: number): number =>
  Math.floor((r * 19595 + g * 38470 + b * 7471 + 0x8000) / 0x10000);

/**
 * For each luma, the least luma at least `MARK_CONTRAST` lighter (256: none).
 * A luma is read as the grey it prints at: float64 on the float32 table, so
 * the service builds the same 256 integers.
 */
export const CONTRAST_PARTNERS: Int32Array = (() => {
  const light = Array.from(SRGB_LINEAR, (value) => value + FLARE);
  return Int32Array.from({ length: 256 }, (_, dark) => {
    for (let lighter = dark; lighter < 256; lighter += 1) {
      if (light[lighter] >= MARK_CONTRAST * light[dark]) return lighter;
    }
    return 256;
  });
})();

/** Whether two lumas contrast as a mark does. */
export const contrasts = (a: number, b: number): boolean =>
  Math.max(a, b) >= CONTRAST_PARTNERS[Math.min(a, b)];

export type Rgb = readonly [number, number, number];

/**
 * The page's own marks: a pixel whose 3x3 neighbourhood (edges held) spans a
 * mark's contrast, or which itself contrasts with the paper that way.
 */
export function marksOf(
  rgb: Uint8Array,
  width: number,
  height: number,
  paper: Rgb | null
): Uint8Array {
  const luma = new Int32Array(width * height);
  for (let i = 0; i < width * height; i += 1) {
    luma[i] = lumaOf(rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2]);
  }
  const ground = paper ? lumaOf(...paper) : null;
  const found = new Uint8Array(width * height);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      let low = 255;
      let high = 0;
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          const sx = Math.min(width - 1, Math.max(0, x + dx));
          const sy = Math.min(height - 1, Math.max(0, y + dy));
          const value = luma[sy * width + sx];
          low = Math.min(low, value);
          high = Math.max(high, value);
        }
      }
      const own = luma[y * width + x];
      const edge = high >= CONTRAST_PARTNERS[low];
      found[y * width + x] = edge || (ground !== null && contrasts(own, ground)) ? 1 : 0;
    }
  }
  return found;
}

/** How far the page keeps its marks (r) and material fades in (f), frame px per axis. */
export interface Reach {
  readonly rx: number;
  readonly ry: number;
  readonly fx: number;
  readonly fy: number;
}

/**
 * One model pixel covers `frame / model` frame px per axis: the page keeps
 * half of it each side of a mark, material fades in across one whole one.
 */
export function reachOf(
  frame: { readonly width: number; readonly height: number },
  model: { readonly width: number; readonly height: number }
): Reach {
  const sx = frame.width / model.width;
  const sy = frame.height / model.height;
  return {
    rx: Math.ceil(sx / 2),
    ry: Math.ceil(sy / 2),
    fx: Math.ceil(sx),
    fy: Math.ceil(sy),
  };
}

/** The core (printed as the page) and the page's weight: 1 in the core, the feather outside. */
export function protectionOf(
  found: Uint8Array,
  width: number,
  height: number,
  reach: Reach
): { readonly core: Uint8Array; readonly weight: Float32Array } {
  const within = (mask: Uint8Array, radiusX: number, radiusY: number) => {
    const rows = new Int32Array(width * height);
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        let count = 0;
        for (let dx = -radiusX; dx <= radiusX; dx += 1) {
          const sx = x + dx;
          if (sx >= 0 && sx < width) count += mask[y * width + sx];
        }
        rows[y * width + x] = count;
      }
    }
    const out = new Int32Array(width * height);
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        let count = 0;
        for (let dy = -radiusY; dy <= radiusY; dy += 1) {
          const sy = y + dy;
          if (sy >= 0 && sy < height) count += rows[sy * width + x];
        }
        out[y * width + x] = count;
      }
    }
    return out;
  };
  const core = Uint8Array.from(within(found, reach.rx, reach.ry), (count) => (count > 0 ? 1 : 0));
  const counts = within(core, reach.fx, reach.fy);
  const area = f32(1 / ((2 * reach.fx + 1) * (2 * reach.fy + 1)));
  const weight = Float32Array.from(counts, (count, i) => (core[i] ? 1 : f32(count * area)));
  return { core, weight };
}

/** The terms of a blend style (its catalogue row). */
export interface BlendTerms {
  readonly keepLuma: number;
  readonly keepChroma: number;
  readonly chromaHeadroom: number;
}

const squareOf = (a: number, b: number) => f32(f32(a * a) + f32(b * b));

/**
 * The style's reading of one pixel: the page's lightness and colour kept at
 * the style's shares over the model's, colour bounded by the page's own chroma
 * plus the style's headroom - the service's `restyle.mixed_lab`.
 */
export function mixedLab(model: Lab, page: Lab, terms: BlendTerms): Lab {
  const keepLuma = f32(terms.keepLuma);
  const restLuma = f32(1 - terms.keepLuma);
  const keepChroma = f32(terms.keepChroma);
  const restChroma = f32(1 - terms.keepChroma);
  const light = f32(f32(restLuma * model[0]) + f32(keepLuma * page[0]));
  let a = f32(f32(restChroma * model[1]) + f32(keepChroma * page[1]));
  let b = f32(f32(restChroma * model[2]) + f32(keepChroma * page[2]));
  const square = squareOf(a, b);
  const limit = f32(lengthOf(squareOf(page[1], page[2])) + f32(terms.chromaHeadroom));
  if (lengthOf(square) > limit) {
    const scale = f32(limit * inverseRoot(square, 2));
    a = f32(a * scale);
    b = f32(b * scale);
  }
  return [light, a, b];
}

/** The page's reading moved toward the style's by `amount` (0: the page). */
export const towardLab = (page: Lab, styled: Lab, amount: number): Lab => [
  f32(page[0] + f32(amount * f32(styled[0] - page[0]))),
  f32(page[1] + f32(amount * f32(styled[1] - page[1]))),
  f32(page[2] + f32(amount * f32(styled[2] - page[2]))),
];

export interface BlendInput extends BlendTerms {
  /** The page frame, RGB bytes, row-major. */
  readonly page: Uint8Array;
  readonly width: number;
  readonly height: number;
  /** The model's frame at its own size, RGB bytes. */
  readonly model: Uint8Array;
  readonly modelWidth: number;
  readonly modelHeight: number;
  /** The palette's paper; null when none is known (edges alone mark the page). */
  readonly paper: Rgb | null;
}

export interface BlendPlanes {
  readonly marks: Uint8Array;
  readonly core: Uint8Array;
  readonly weight: Float32Array;
  readonly generated: Uint8Array;
  readonly rgb: Uint8Array;
}

export function blendCpu(input: BlendInput): BlendPlanes {
  const { page, width, height } = input;
  const generated = upscaleBilinear(input.model, input.modelWidth, input.modelHeight, {
    width,
    height,
  });
  const found = marksOf(page, width, height, input.paper);
  const reach = reachOf({ width, height }, { width: input.modelWidth, height: input.modelHeight });
  const { core, weight } = protectionOf(found, width, height, reach);
  const rgb = new Uint8Array(width * height * 3);
  for (let i = 0; i < width * height; i += 1) {
    const at = i * 3;
    if (core[i]) {
      rgb.set(page.subarray(at, at + 3), at);
      continue;
    }
    const pageLab = labOf(page[at], page[at + 1], page[at + 2]);
    const styled = mixedLab(labOf(generated[at], generated[at + 1], generated[at + 2]), pageLab, input);
    rgb.set(rgbOfLab(towardLab(pageLab, styled, f32(1 - weight[i]))), at);
  }
  return { marks: found, core, weight, generated, rgb };
}
