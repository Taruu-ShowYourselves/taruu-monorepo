/**
 * The ink map as pixels (docs/SITE_DIFFUSION.md §3a): every frame pixel's drum
 * and whether it lies in a photograph - the service's `_rasterise`. Regions
 * paint in order, so a later box overrides an earlier one; boxes are clipped
 * to the frame. Pure: the CPU reference, and the instance data the GPU draws
 * the same boxes from.
 */

import type { InkMapHeader } from './ink-map';

export interface InkRaster {
  readonly width: number;
  readonly height: number;
  /** Drum per pixel, row-major: 0 = black ink, i = spot i - 1. */
  readonly drum: Uint8Array;
  /** 1 inside a photograph's box. */
  readonly photo: Uint8Array;
}

type Box = readonly [number, number, number, number];

function fill(target: Uint8Array, width: number, height: number, box: Box, value: number) {
  const [x, y, w, h] = box;
  const left = Math.max(0, x);
  const right = Math.max(0, Math.min(width, x + w));
  const top = Math.max(0, y);
  const bottom = Math.max(0, Math.min(height, y + h));
  for (let row = top; row < bottom; row += 1) {
    target.fill(value, row * width + left, row * width + Math.max(left, right));
  }
}

export function rasteriseInk(
  header: Pick<InkMapHeader, 'regions' | 'images'>,
  width: number,
  height: number
): InkRaster {
  const drum = new Uint8Array(width * height);
  const photo = new Uint8Array(width * height);
  for (const [index, ...box] of header.regions) fill(drum, width, height, box, index);
  for (const box of header.images) fill(photo, width, height, box, 1);
  return { width, height, drum, photo };
}

/**
 * The same boxes as GPU instances, in paint order: x, y, width, height, value
 * per box (regions: the drum; photographs: 1).
 */
export function inkInstances(header: Pick<InkMapHeader, 'regions' | 'images'>): {
  readonly regions: Float32Array;
  readonly images: Float32Array;
} {
  const regions = new Float32Array(header.regions.length * 5);
  header.regions.forEach(([index, x, y, w, h], at) => regions.set([x, y, w, h, index], at * 5));
  const images = new Float32Array(header.images.length * 5);
  header.images.forEach(([x, y, w, h], at) => images.set([x, y, w, h, 1], at * 5));
  return { regions, images };
}
