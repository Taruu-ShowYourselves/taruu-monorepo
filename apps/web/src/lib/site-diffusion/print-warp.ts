/**
 * The GPU's `MODEL_WARP` on the CPU (docs/SITE_DIFFUSION.md §3a, phase D):
 * which part of a texture layer a print pixel samples, and whether the layer
 * maps it at all. Presence is decided on integer pixel ranges (`rangeOf`), so
 * it is exact everywhere; sampling mirrors the shader's float32 steps one
 * rounding at a time, the reference the GL harness compares against. Pure.
 */

import type { Rect } from './ink-map';
import {
  isBlank,
  pxScaleOf,
  rangeOf,
  type ModelWarp,
  type PixelRange,
  type Size,
  type WarpRegion,
} from './model-warp';
import { rint } from './print-upscale';

const f32 = Math.fround;

/** A warp as the print tests it: every rectangle as a range of frame pixels. */
export interface WarpRanges {
  readonly base: PixelRange;
  readonly holes: readonly PixelRange[];
  readonly pieces: readonly PixelRange[];
}

export function rangesOf(warp: ModelWarp, visible: Rect, size: Size): WarpRanges {
  const scale = pxScaleOf(visible, size);
  const range = (rect: Rect) => rangeOf(rect, visible, scale, size);
  return {
    base: range(warp.base.target),
    holes: warp.holes.map(range),
    pieces: warp.pieces.map((piece) => range(piece.target)),
  };
}

const within = (range: PixelRange, x: number, y: number) =>
  x >= range[0] && y >= range[1] && x < range[2] && y < range[3];

/**
 * The region a layer samples frame pixel (x, y) through; null where it maps
 * nothing. The last piece the pixel is in decides it; outside every piece the
 * base does, except where an anchored surface was.
 */
export function regionAt(
  warp: ModelWarp,
  ranges: WarpRanges,
  x: number,
  y: number
): WarpRegion | null {
  for (let k = warp.pieces.length - 1; k >= 0; k -= 1) {
    if (within(ranges.pieces[k], x, y)) {
      const piece = warp.pieces[k];
      return isBlank(piece) ? null : piece;
    }
  }
  if (!within(ranges.base, x, y)) return null;
  return ranges.holes.some((hole) => within(hole, x, y)) ? null : warp.base;
}

/** A texture layer: the model's RGB bytes at its own size. */
export interface ModelBytes {
  readonly rgb: Uint8Array;
  readonly size: Size;
}

/**
 * The layer's bytes at frame pixel (x, y) through `region`: the contract's
 * bilinear (edges held, half to even) at the warped position, step by step as
 * the shader computes it.
 */
export function sampleAt(
  model: ModelBytes,
  region: WarpRegion,
  visible: Rect,
  pxScale: readonly [number, number],
  x: number,
  y: number
): [number, number, number] {
  const axis = (p: number, axisIndex: 0 | 1, limit: number) => {
    const start = axisIndex === 0 ? visible.x : visible.y;
    const target = axisIndex === 0 ? region.target.x : region.target.y;
    const v = f32(f32(start) + f32(f32(p + 0.5) * pxScale[axisIndex]));
    const scaled = f32(f32(v - f32(target)) * region.scale[axisIndex]);
    const raw = f32(f32(region.origin[axisIndex] + scaled) - 0.5);
    const position = Math.min(limit - 1, Math.max(0, raw));
    const first = Math.floor(position);
    const weight = f32(position - first);
    return {
      first,
      second: Math.min(first + 1, limit - 1),
      weight,
      rest: f32(1 - weight),
    };
  };
  const { width, height } = model.size;
  const xs = axis(x, 0, width);
  const ys = axis(y, 1, height);
  const at = (px: number, py: number, c: number) => model.rgb[(py * width + px) * 3 + c];
  const out: [number, number, number] = [0, 0, 0];
  for (let c = 0; c < 3; c += 1) {
    const top = f32(
      f32(at(xs.first, ys.first, c) * xs.rest) + f32(at(xs.second, ys.first, c) * xs.weight)
    );
    const bottom = f32(
      f32(at(xs.first, ys.second, c) * xs.rest) + f32(at(xs.second, ys.second, c) * xs.weight)
    );
    const value = f32(f32(top * ys.rest) + f32(bottom * ys.weight));
    out[c] = Math.min(255, Math.max(0, rint(value)));
  }
  return out;
}

/** One layer over a whole frame: 1 where it maps nothing, and its bytes where it does. */
export function layerPlanes(
  model: ModelBytes,
  warp: ModelWarp,
  visible: Rect,
  size: Size
): { readonly unmapped: Uint8Array; readonly rgb: Uint8Array } {
  const ranges = rangesOf(warp, visible, size);
  const scale = pxScaleOf(visible, size);
  const unmapped = new Uint8Array(size.width * size.height);
  const rgb = new Uint8Array(size.width * size.height * 3);
  for (let y = 0; y < size.height; y += 1) {
    for (let x = 0; x < size.width; x += 1) {
      const region = regionAt(warp, ranges, x, y);
      const i = y * size.width + x;
      if (!region) {
        unmapped[i] = 1;
        continue;
      }
      rgb.set(sampleAt(model, region, visible, scale, x, y), i * 3);
    }
  }
  return { unmapped, rgb };
}
