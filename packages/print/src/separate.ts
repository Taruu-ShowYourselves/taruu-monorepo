/**
 * The riso separation on the CPU (docs/SITE_DIFFUSION.md §3a,
 * docs/REAL_TIME_DIFFUSION_UI.md §13.2a): the service's
 * `restyle.separate_planes`, stage for stage, in float32 as numpy computes
 * it, from the ink map as pixels. The site rasterises its map from the DOM's
 * boxes (`separateCpu`); the canvas reads its map off each frame's guide.
 * Both print through this one separation, and it is the reference the GPU
 * print mirrors pass for pass.
 */

import { lightnessOf } from './lab';

const f32 = Math.fround;

export type Rgb = readonly [number, number, number];

export interface PrintInks {
  readonly paper: Rgb;
  readonly ink: Rgb;
  readonly spots: readonly Rgb[];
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
    plane[i] = lightnessOf(rgb[i * 3] ?? 0, rgb[i * 3 + 1] ?? 0, rgb[i * 3 + 2] ?? 0);
  }
  return plane;
};

/** L of white, on the 0-255 scale `lightnessOf` reads. */
const WHITE_LIGHT = 255;

/**
 * The lightness a drum's coverage spans from the paper: signed, so a light
 * ink on a dark paper (the canvas's ink paper) prints as a dark ink on a
 * light one, and held at least a unit from nought - on a light paper the
 * service's `max(paper - ink, 1)`.
 */
export const spanOf = (paperLight: number, inkLight: number): number => {
  const span = paperLight - inkLight;
  return span < 0 ? Math.min(span, -1) : Math.max(span, 1);
};

/**
 * Whether a pixel on a spot drum prints in the ink instead (the midpoint
 * rule, strict): it lies nearer the ink's lightness than the spot's - dark
 * line work on a spot prints black, as the service rules it.
 */
export const nearerInk = (light: number, spotLight: number, inkLight: number): boolean => {
  const midpoint = f32(f32(spotLight + inkLight) / 2);
  return inkLight <= spotLight ? light < midpoint : light > midpoint;
};

/**
 * The most tone a separation puts on black ink where the page has no ink
 * (`restyle.off_ink_tone`, float64 as there): the page at the screen's first
 * level, the model at the far end from the paper - black on a light paper.
 */
export function offInkTone(
  keepLuma: number,
  paperLight: number,
  inkLight: number,
  cell: number
): number {
  const first = 0.5 / (2 * cell) ** 2;
  const span = spanOf(paperLight, inkLight);
  const far = span > 0 ? 0 : WHITE_LIGHT;
  return keepLuma * first + ((1 - keepLuma) * (paperLight - far)) / span;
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
      for (let k = 0; k < along; k += 1) count[k + 1] = (count[k] ?? 0) + (input[a * stride + k * step] ?? 0);
      for (let k = 0; k < along; k += 1) {
        const hi = Math.min(k + radius + 1, along);
        const lo = Math.max(k - radius, 0);
        out[a * stride + k * step] = (count[hi] ?? 0) - (count[lo] ?? 0) > 0 ? 1 : 0;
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
  for (let i = 0; i < count; i += 1) core[i] = (core[i] ?? 0) | (marks[i] ?? 0);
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
      const rank = Math.floor((tile[((y + oy) % period) * period + ((x + ox) % period)] ?? 1) * ranks);
      if (core[at] && rank < reach) cut[dots[at] ?? 0] = 1;
    }
  }
  for (let i = 0; i < count; i += 1) clear[i] = core[i] || cut[dots[i] ?? 0] ? 0 : 1;
  return { core, clear };
}

/** The ink map as pixels and the frame a separation prints. */
export interface SeparateInput {
  /** The page, RGB bytes, row-major: its lightness is the line work. */
  readonly page: Uint8Array;
  readonly width: number;
  readonly height: number;
  readonly inks: PrintInks;
  /** Drum per pixel: 0 the ink, i the spot i - 1. Read, not written. */
  readonly drum: Uint8Array;
  /** 1 where the pixel lies in a photograph: screened whole. */
  readonly photo: Uint8Array;
  /** The marks that vouch for the page's text (1 per pixel), grown along rows by a cell. */
  readonly marks: Uint8Array;
  /** Whether the marks are whole: the core's guard is then one pixel, else a cell. */
  readonly marksWhole: boolean;
  /** The frame's place on the screen's lattice: the tile is anchored to the page's origin. */
  readonly origin: readonly [number, number];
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

/** The separation: each pixel the paper plus one drum's coverage, the tone screened in whole dots clear of the ink. */
export function separate(input: SeparateInput): PrintPlanes {
  const { page, width, height, inks, photo, tile, cell, keepLuma, origin } = input;
  const count = width * height;
  const pageLight = lightnessPlane(page, count);
  const generatedLight = input.generated ? lightnessPlane(input.generated, count) : pageLight;
  const keep = f32(keepLuma);
  const rest = f32(1 - keepLuma);

  const palette = [inks.ink, ...inks.spots];
  const paperLight = lightnessOf(...inks.paper);
  const inkLight = palette.map((colour) => lightnessOf(...colour));
  const blackLight = lightnessOf(...inks.ink);
  const lightOf = (d: number): number => inkLight[d] ?? blackLight;
  const drum = Uint8Array.from(input.drum);
  const period = 2 * cell;
  // The screen's first level: anything above it would print a dot.
  const firstLevel = cell >= 1 ? f32(0.5 / period ** 2) : 0;

  const line = new Float32Array(count);
  const tone = new Float32Array(count);
  const inked = new Uint8Array(count);
  for (let i = 0; i < count; i += 1) {
    const light = pageLight[i] ?? paperLight;
    const spot = drum[i] ?? 0;
    const d = spot > 0 && nearerInk(light, lightOf(spot), blackLight) ? 0 : spot;
    drum[i] = d;
    const span = f32(spanOf(paperLight, lightOf(d)));
    const shown = f32(f32(keep * light) + f32(rest * (generatedLight[i] ?? paperLight)));
    tone[i] = Math.min(1, Math.max(0, f32(f32(paperLight - shown) / span)));
    const covered = Math.min(1, Math.max(0, f32(f32(paperLight - light) / span)));
    line[i] = covered;
    inked[i] = covered > firstLevel ? 1 : 0;
  }

  // A dot keeps a pixel off ink where the marks vouch for the text, a cell where not.
  const reach =
    cell >= 1 ? screenReach(cell, offInkTone(keepLuma, paperLight, blackLight, cell)) : 0;
  const { core, clear } = clearOf(
    inked,
    input.marks,
    width,
    height,
    { tile, cell, reach },
    origin,
    input.marksWhole ? 1 : Math.max(cell, 1)
  );
  const screened = new Float32Array(count);
  const amount = new Float32Array(count);
  const rgb = new Uint8Array(count * 3);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const i = y * width + x;
      const inPhoto = photo[i] === 1;
      const ofLine = line[i] ?? 0;
      const ofTone = tone[i] ?? 0;
      const value = inPhoto ? Math.max(ofTone, ofLine) : ofTone;
      const threshold =
        tile && cell >= 1
          ? (tile[((y + origin[1]) % period) * period + ((x + origin[0]) % period)] ?? 1)
          : null;
      const dot = threshold === null ? value : value > threshold ? 1 : 0;
      const shown = inPhoto || clear[i] === 1 ? dot : 0;
      screened[i] = shown;
      const d = drum[i] ?? 0;
      const covered = inPhoto ? shown : d > 0 ? ofLine : Math.max(ofLine, shown);
      amount[i] = covered;
      const colour = palette[d] ?? inks.ink;
      for (let c = 0; c < 3; c += 1) {
        const paper = inks.paper[c] ?? 0;
        const mixed = f32(paper + f32(covered * f32((colour[c] ?? paper) - paper)));
        rgb[i * 3 + c] = Math.min(255, Math.max(0, rint(mixed)));
      }
    }
  }
  return { drum, photo, core, clear, screened, amount, rgb };
}

/** A frame that is its own page (docs/REAL_TIME_DIFFUSION_UI.md §13.2a): its bytes and ink map. */
export interface OnInkInput {
  /** The frame, RGBA bytes, row-major: printed in place. */
  readonly rgba: Uint8ClampedArray;
  readonly width: number;
  readonly height: number;
  readonly inks: PrintInks;
  /** Drum per pixel, as `SeparateInput.drum`. */
  readonly drum: Uint8Array;
  /** Where the frame is meant to carry ink: whole marks. */
  readonly marks: Uint8Array;
  readonly origin: readonly [number, number];
  readonly tile: Float32Array | null;
  readonly cell: number;
  readonly keepLuma: number;
}

/**
 * The separation of a frame with no page beside it: the page is the frame on
 * its ink and the paper off it, the model the frame - so on the ink the line
 * is the frame's own, off it the tone is the frame's at the model's share.
 */
export function printOnInk(input: OnInkInput): void {
  const { rgba, width, height, marks, inks } = input;
  const count = width * height;
  const generated = new Uint8Array(count * 3);
  const page = new Uint8Array(count * 3);
  for (let i = 0; i < count; i += 1) {
    for (let c = 0; c < 3; c += 1) {
      const byte = rgba[i * 4 + c] ?? 0;
      generated[i * 3 + c] = byte;
      page[i * 3 + c] = marks[i] ? byte : (inks.paper[c] ?? byte);
    }
  }
  const { rgb } = separate({
    ...input,
    page,
    generated,
    photo: new Uint8Array(count),
    marksWhole: true,
  });
  for (let i = 0; i < count; i += 1) {
    for (let c = 0; c < 3; c += 1) rgba[i * 4 + c] = rgb[i * 3 + c] ?? 0;
  }
}
