/**
 * The local print on the CPU (docs/SITE_DIFFUSION.md §3a): the service's
 * `restyle.separate_planes`, stage for stage, in float32 as numpy computes it.
 * It is the reference the GPU print (`print-gl.ts`) mirrors pass for pass,
 * and it is checked against the service's own planes
 * (`__fixtures__/print-goldens.json`).
 */

import type { InkMapHeader } from './ink-map';
import { rasteriseInk, rasteriseMarks } from './ink-raster';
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
  /**
   * Share of the page's own lightness in the shown frame (1: the page alone):
   * the style's, which also bounds the tone off ink (`offInkTone`).
   */
  readonly keepLuma: number;
  /** The model's frame, RGB bytes at the page's size; the page itself when absent. */
  readonly generated?: Uint8Array;
}

export interface PrintPlanes {
  readonly drum: Uint8Array;
  readonly photo: Uint8Array;
  readonly core: Uint8Array;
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
 * The most tone a separation puts on black ink where the page has no ink
 * (`restyle.off_ink_tone`, float64 as there): the page at the screen's first
 * level, the model black.
 */
export function offInkTone(
  keepLuma: number,
  paperLight: number,
  inkLight: number,
  cell: number
): number {
  const first = 0.5 / (2 * cell) ** 2;
  return keepLuma * first + ((1 - keepLuma) * paperLight) / Math.max(paperLight - inkLight, 1);
}

/**
 * How many of the screen's ranks a tone of at most `top` can print
 * (`screen.screen_reach`): every rank r with r / N <= top, half a level clear
 * of the first rank left out.
 */
export function screenReach(cell: number, top: number): number {
  const count = (2 * cell) ** 2;
  return Math.min(count, Math.floor(top * count) + 1);
}

/**
 * The screen's dot a tile pixel belongs to (`screen.screen_dots`): the nearest
 * centre of the lattice {(i·cell, j·cell) : i + j even}, the upper one on a
 * diamond's edge. `x` and `y` are non-negative tile coordinates.
 */
export function screenDot(x: number, y: number, cell: number): [number, number] {
  const i0 = Math.floor(x / cell);
  const j0 = Math.floor(y / cell);
  const fx = x - i0 * cell;
  const fy = y - j0 * cell;
  const even = (i0 + j0) % 2 === 0;
  const first = even ? fx + fy <= cell : fy <= fx;
  const i = even === first ? i0 : i0 + 1;
  return [i, first ? j0 : j0 + 1];
}

/**
 * Every pixel within `radius` of `mask` (`restyle.grown`): along rows and
 * columns a square, along rows alone a bar; nothing outside the frame.
 */
export function grown(
  mask: Uint8Array,
  width: number,
  height: number,
  radius: number,
  columns = true
): Uint8Array {
  const pass = (input: Uint8Array, along: number, across: number, step: number, stride: number) => {
    const out = new Uint8Array(width * height);
    const count = new Int32Array(along + 1);
    for (let a = 0; a < across; a += 1) {
      for (let k = 0; k < along; k += 1) count[k + 1] = count[k] + input[a * stride + k * step];
      for (let k = 0; k < along; k += 1) {
        const hi = Math.min(k + radius + 1, along);
        const lo = Math.max(k - radius, 0);
        out[a * stride + k * step] = count[hi] - count[lo] > 0 ? 1 : 0;
      }
    }
    return out;
  };
  const rows = pass(mask, width, height, 1, width);
  return columns ? pass(rows, height, width, width, 1) : rows;
}

/**
 * Where texture may print, whole dots only (`restyle.clear_of`): the core is
 * the DOM's marks grown along rows by a cell (past a line's end, where its
 * punctuation sits) and every pixel within `guard` of the page's ink, and a
 * dot is cut when any pixel of it that can print (a rank below `reach`) is in
 * the core. The tile is anchored to the page (`origin`).
 */
export function clearOf(
  ink: Uint8Array,
  dom: Uint8Array,
  width: number,
  height: number,
  screen: { readonly tile: Float32Array | null; readonly cell: number; readonly reach: number },
  origin: readonly [number, number],
  guard: number
): { core: Uint8Array; clear: Uint8Array } {
  const count = width * height;
  const { tile, cell, reach } = screen;
  const screened = cell >= 1 && tile !== null;
  const core = grown(ink, width, height, guard);
  const marks = screened ? grown(dom, width, height, cell, false) : dom;
  for (let i = 0; i < count; i += 1) core[i] |= marks[i];
  const clear = new Uint8Array(count);
  if (!screened) return { core, clear: clear.fill(1) };
  const period = 2 * cell;
  const ranks = period * period;
  const ox = origin[0] % period;
  const oy = origin[1] % period;
  const cols = Math.floor((width - 1 + ox) / cell) + 2;
  const dots = new Int32Array(count);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const [i, j] = screenDot(x + ox, y + oy, cell);
      dots[y * width + x] = j * cols + i;
    }
  }
  const cut = new Uint8Array((Math.floor((height - 1 + oy) / cell) + 2) * cols);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const at = y * width + x;
      // The tile holds (rank + 1/2) / N: its rank is the whole part of N times it.
      const rank = Math.floor(tile[((y + oy) % period) * period + ((x + ox) % period)] * ranks);
      if (core[at] && rank < reach) cut[dots[at]] = 1;
    }
  }
  for (let i = 0; i < count; i += 1) clear[i] = core[i] || cut[dots[i]] ? 0 : 1;
  return { core, clear };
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

  // A dot keeps a pixel off ink where the DOM's line boxes vouch for the text, a cell where not.
  const marks = inkMap.marks ?? [];
  const whole = marks.length > 0 && inkMap.marksClipped !== true;
  const reach =
    cell >= 1 ? screenReach(cell, offInkTone(keepLuma, paperLight, inkLight[0], cell)) : 0;
  const { core, clear } = clearOf(
    inked,
    rasteriseMarks(marks, width, height),
    width,
    height,
    { tile, cell, reach },
    inkMap.origin,
    whole ? 1 : Math.max(cell, 1)
  );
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
  return { drum, photo, core, clear, screened, amount, rgb };
}
