/**
 * The ink map as pixels (docs/SITE_DIFFUSION.md §3a): every frame pixel's drum
 * and whether it lies in a photograph - the service's `_rasterise`. Regions
 * paint in order, so a later box overrides an earlier one; boxes are clipped
 * to the frame. Pure: the CPU reference, and the instance data the GPU draws
 * the same boxes from.
 */

import type { GroundBox, InkMapHeader, MarkBox } from './ink-map';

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

/**
 * The DOM's own marks as pixels (phase D; the service's `contract.dom_marks`):
 * boxes in paint order, a mark setting 1 and an occluder 0 - so what an
 * opaque surface covers is not marked, and what it holds is marked again.
 */
export function rasteriseMarks(
  marks: readonly MarkBox[],
  width: number,
  height: number
): Uint8Array {
  const plane = new Uint8Array(width * height);
  for (const [on, ...box] of marks) fill(plane, width, height, box, on);
  return plane;
}

/** The same boxes as GPU instances, in paint order: value 255 for a mark, 0 for an occluder. */
export const markInstances = (marks: readonly MarkBox[]): Float32Array => {
  const out = new Float32Array(marks.length * 5);
  marks.forEach(([on, x, y, w, h], at) => out.set([x, y, w, h, on ? 255 : 0], at * 5));
  return out;
};

/**
 * The DOM's grounds as pixels (phase G; the service's `contract.ground_plane`):
 * boxes in paint order, each setting its index over what was painted before
 * it; 0, the root, where none does.
 */
export function rasteriseGrounds(
  grounds: readonly GroundBox[],
  width: number,
  height: number
): Uint8Array {
  const plane = new Uint8Array(width * height);
  for (const [index, ...box] of grounds) fill(plane, width, height, box, index);
  return plane;
}

/** The same boxes as GPU instances, in paint order: x, y, width, height, index. */
export const groundInstances = (grounds: readonly GroundBox[]): Float32Array => {
  const out = new Float32Array(grounds.length * 5);
  grounds.forEach(([index, x, y, w, h], at) => out.set([x, y, w, h, index], at * 5));
  return out;
};
