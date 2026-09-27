/**
 * The local print on the CPU (docs/SITE_DIFFUSION.md §3a): the service's
 * `restyle.separate_planes`, stage for stage, in float32 as numpy computes it.
 * It is the reference the GPU print (`print-gl.ts`) mirrors pass for pass,
 * and it is checked against the service's own planes
 * (`__fixtures__/print-goldens.json`).
 */

import type { InkMapHeader } from './ink-map';
import { rasteriseInk } from './ink-raster';
import { lightnessOf } from './print-lab';

const f32 = Math.fround;

export type Rgb = readonly [number, number, number];

export interface PrintInks {
  readonly paper: Rgb;
  readonly ink: Rgb;
  readonly spots: readonly Rgb[];
}

export interface PrintInput {
  /** The page frame, RGB bytes, row-major. */
  readonly page: Uint8Array;
  readonly width: number;
  readonly height: number;
  readonly inks: PrintInks;
  readonly inkMap: InkMapHeader;
  /** The screen tile (`tileOf`), T × T; null for an unscreened print (cell 0). */
  readonly tile: Float32Array | null;
  readonly cell: number;
  /** Share of the page's own lightness in the shown frame (1: the page alone). */
  readonly keepLuma: number;
  /** The model's frame, RGB bytes at the page's size; the page itself when absent. */
  readonly generated?: Uint8Array;
}

export interface PrintPlanes {
  readonly drum: Uint8Array;
  readonly photo: Uint8Array;
  readonly clear: Uint8Array;
  readonly screened: Float32Array;
  readonly amount: Float32Array;
  readonly rgb: Uint8Array;
}

/** numpy's `rint`: halves to even. */
const rint = (value: number): number => {
  const floor = Math.floor(value);
  const rest = value - floor;
  if (rest !== 0.5) return Math.round(value);
  return floor % 2 === 0 ? floor : floor + 1;
};

const lightnessPlane = (rgb: Uint8Array, count: number): Float32Array => {
  const plane = new Float32Array(count);
  for (let i = 0; i < count; i += 1) {
    plane[i] = lightnessOf(rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2]);
  }
  return plane;
};

/**
 * Where texture may print: not within one screen cell of the page's ink. The
 * ink is reduced to the cell grid (a block is inked if any pixel is), grown by
 * one block each way, and the grid is anchored to the page (`origin`).
 */
export function clearOf(
  ink: Uint8Array,
  width: number,
  height: number,
  cell: number,
  origin: readonly [number, number]
): Uint8Array {
  const clear = new Uint8Array(width * height);
  if (cell < 1) return clear.fill(1);
  const ox = origin[0] % cell;
  const oy = origin[1] % cell;
  const cols = Math.ceil((width + ox) / cell);
  const rows = Math.ceil((height + oy) / cell);
  const blocks = new Uint8Array(cols * rows);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (ink[y * width + x])
        blocks[Math.floor((y + oy) / cell) * cols + Math.floor((x + ox) / cell)] = 1;
    }
  }
  const near = (bx: number, by: number): boolean => {
    for (let dy = -1; dy <= 1; dy += 1) {
      for (let dx = -1; dx <= 1; dx += 1) {
        const x = bx + dx;
        const y = by + dy;
        if (x >= 0 && y >= 0 && x < cols && y < rows && blocks[y * cols + x]) return true;
      }
    }
    return false;
  };
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      clear[y * width + x] = near(Math.floor((x + ox) / cell), Math.floor((y + oy) / cell)) ? 0 : 1;
    }
  }
  return clear;
}

export function separateCpu(input: PrintInput): PrintPlanes {
  const { page, width, height, inks, inkMap, tile, cell, keepLuma } = input;
  const count = width * height;
  const pageLight = lightnessPlane(page, count);
  const generatedLight = input.generated ? lightnessPlane(input.generated, count) : pageLight;
  const keep = f32(keepLuma);
  const rest = f32(1 - keepLuma);

  const palette = [inks.ink, ...inks.spots];
  const paperLight = lightnessOf(...inks.paper);
  const inkLight = palette.map((colour) => lightnessOf(...colour));
  const { drum, photo } = rasteriseInk(inkMap, width, height);
  const period = 2 * cell;
  // The screen's first level: anything above it would print a dot.
  const firstLevel = cell >= 1 ? f32(0.5 / period ** 2) : 0;

  const line = new Float32Array(count);
  const tone = new Float32Array(count);
  const inked = new Uint8Array(count);
  for (let i = 0; i < count; i += 1) {
    const light = pageLight[i];
    // Dark line work on a spot prints black: the midpoint rule, strict.
    if (drum[i] > 0 && light < f32(f32(inkLight[drum[i]] + inkLight[0]) / 2)) drum[i] = 0;
    const span = Math.max(f32(paperLight - inkLight[drum[i]]), 1);
    const shown = f32(f32(keep * light) + f32(rest * generatedLight[i]));
    tone[i] = Math.min(1, Math.max(0, f32(f32(paperLight - shown) / span)));
    line[i] = Math.min(1, Math.max(0, f32(f32(paperLight - light) / span)));
    inked[i] = line[i] > firstLevel ? 1 : 0;
  }

  const clear = clearOf(inked, width, height, cell, inkMap.origin);
  const screened = new Float32Array(count);
  const amount = new Float32Array(count);
  const rgb = new Uint8Array(count * 3);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const i = y * width + x;
      const value = photo[i] ? Math.max(tone[i], line[i]) : tone[i];
      const threshold =
        tile && cell >= 1
          ? tile[((y + inkMap.origin[1]) % period) * period + ((x + inkMap.origin[0]) % period)]
          : null;
      const dot = threshold === null ? value : value > threshold ? 1 : 0;
      screened[i] = photo[i] || clear[i] ? dot : 0;
      amount[i] = photo[i] ? screened[i] : drum[i] > 0 ? line[i] : Math.max(line[i], screened[i]);
      const colour = palette[drum[i]];
      for (let c = 0; c < 3; c += 1) {
        const paper = inks.paper[c];
        const mixed = f32(paper + f32(amount[i] * f32(colour[c] - paper)));
        rgb[i * 3 + c] = Math.min(255, Math.max(0, rint(mixed)));
      }
    }
  }
  return { drum, photo, clear, screened, amount, rgb };
}
