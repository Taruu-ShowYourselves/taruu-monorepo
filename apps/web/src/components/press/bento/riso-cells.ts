/**
 * The riso field's cell maths (docs/HOME_BENTO_STUDY.md §4.4): an image,
 * averaged to one sample per screen cell, printed as press dots on the two
 * drums the site prints with - spot red and ink.
 *
 * Coverage and the spot/ink rule are the separation's own (`@sync/print`):
 * lightness by `lightnessOf`, the drum's span by `spanOf`, dark line work on
 * a spot going to ink by `nearerInk`. What this module adds is only the
 * choice of drum for a full-colour sample, by the same midpoint idiom in the
 * a·b plane: a sample is spot when it lies nearer the spot's chroma than the
 * neutral axis.
 */

import { press } from '@sync/design-tokens/press';
import { labOf, lightnessOf } from '@sync/print/lab';
import { nearerInk, spanOf, type PrintInks, type Rgb } from '@sync/print/separate';

/**
 * The field's motion, in one table. The entry is the spec's 1.2 s fall into
 * place, staggered down the rows; the idle is a roller band crossing the
 * plate once per `bandSeconds`, swelling the dots under it - a pass slow
 * enough to read as the press turning, visible enough not to read as a still.
 * A plate whose size moves reprints once it has rested, not on every frame
 * of the move.
 */
export const RISO_MOTION = {
  entrySeconds: 1.2,
  /** Of the entry, the share spent staggering rows rather than falling. */
  entrySpread: 0.5,
  /** How far a dot starts from its place, in cells. */
  scatterCells: 8,
  /** The idle band redraws at most this often; the entry runs every frame. */
  idleFps: 30,
  bandSeconds: 9,
  /** The band's half height, in cells. */
  bandCells: 6,
  /** A dot's growth at the band's centre, as a share of its radius. */
  swell: 0.45,
  /** Dots below this radius are paper: under a third of a CSS pixel nothing prints. */
  minRadiusPx: 1 / 3,
  maxDpr: 2,
  /**
   * How long a printed plate's new size must hold before it reprints: two
   * reveals, one for what moves the plate to come to rest and one for what
   * that move brings in after it (the spotlight's cuts print a reveal after
   * the spotlight settles). A window dragged, or a stage that shrinks and
   * grows back, costs one print or none.
   */
  restSeconds: (2 * press.motion.durationRevealMs) / 1000,
} as const;

/** The two drums a cell can print on. */
export const DRUM_INK = 0;
export const DRUM_SPOT = 1;

export interface RisoCells {
  readonly cols: number;
  readonly rows: number;
  /** Ink coverage per cell, 0..1, row-major. */
  readonly coverage: Float32Array;
  /** `DRUM_INK` or `DRUM_SPOT` per cell, row-major. */
  readonly drum: Uint8Array;
}

/** A two-drum press: paper, ink, and one spot. */
export interface RisoInks {
  readonly paper: Rgb;
  readonly ink: Rgb;
  readonly spot: Rgb;
}

export const printInksOf = (inks: RisoInks): PrintInks => ({
  paper: inks.paper,
  ink: inks.ink,
  spots: [inks.spot],
});

const clamp01 = (value: number): number => Math.min(1, Math.max(0, value));

const squareDistance = (a: number, b: number, x: number, y: number): number =>
  (a - x) ** 2 + (b - y) ** 2;

/**
 * Whether a sample prints on the spot drum: its a·b lies nearer the spot's
 * than the neutral axis, and its lightness nearer the spot's than the ink's
 * (`nearerInk`'s midpoint rule, so line work inside a red field stays black).
 */
export function isSpot(rgb: Rgb, inks: RisoInks): boolean {
  const [, a, b] = labOf(...rgb);
  const [, spotA, spotB] = labOf(...inks.spot);
  const chromatic = squareDistance(a, b, spotA, spotB) < squareDistance(a, b, 0, 0);
  if (!chromatic) return false;
  return !nearerInk(lightnessOf(...rgb), lightnessOf(...inks.spot), lightnessOf(...inks.ink));
}

/**
 * Coverage of one sample on its drum: how far it sits from the paper toward
 * the drum's colour, over the drum's span.
 */
export function coverageOf(rgb: Rgb, drumColour: Rgb, paper: Rgb): number {
  const paperLight = lightnessOf(...paper);
  const span = spanOf(paperLight, lightnessOf(...drumColour));
  return clamp01((paperLight - lightnessOf(...rgb)) / span);
}

/** The cells of an RGBA sample grid (one pixel per cell, as `getImageData` gives it). */
export function cellsOf(
  rgba: Uint8ClampedArray,
  cols: number,
  rows: number,
  inks: RisoInks
): RisoCells {
  const count = cols * rows;
  const coverage = new Float32Array(count);
  const drum = new Uint8Array(count);
  for (let i = 0; i < count; i += 1) {
    const at = i * 4;
    const alpha = (rgba[at + 3] ?? 255) / 255;
    // A transparent pixel is paper: blend the sample over it first.
    const over = (channel: number, paper: number): number =>
      Math.round((rgba[at + channel] ?? paper) * alpha + paper * (1 - alpha));
    const rgb: Rgb = [over(0, inks.paper[0]), over(1, inks.paper[1]), over(2, inks.paper[2])];
    const spot = isSpot(rgb, inks);
    drum[i] = spot ? DRUM_SPOT : DRUM_INK;
    coverage[i] = coverageOf(rgb, spot ? inks.spot : inks.ink, inks.paper);
  }
  return { cols, rows, coverage, drum };
}

/** A dot's radius for its coverage: the disc's area is the cell's inked share. */
export const dotRadius = (coverage: number, cell: number): number =>
  cell * Math.sqrt(clamp01(coverage) / Math.PI);

export interface Crop {
  readonly sx: number;
  readonly sy: number;
  readonly sw: number;
  readonly sh: number;
}

/** The source rectangle that covers a target box without distortion (`object-fit: cover`). */
export function coverCrop(srcW: number, srcH: number, dstW: number, dstH: number): Crop {
  const scale = Math.max(dstW / srcW, dstH / srcH);
  const sw = dstW / scale;
  const sh = dstH / scale;
  return { sx: (srcW - sw) / 2, sy: (srcH - sh) / 2, sw, sh };
}

export interface Placement {
  readonly dx: number;
  readonly dy: number;
  readonly dw: number;
  readonly dh: number;
}

/**
 * Where an image lands whole inside a target box (`object-fit: contain`),
 * centred: geography must not be cropped, so the map prints this way.
 */
export function containPlacement(srcW: number, srcH: number, dstW: number, dstH: number): Placement {
  const scale = Math.min(dstW / srcW, dstH / srcH);
  const dw = srcW * scale;
  const dh = srcH * scale;
  return { dx: (dstW - dw) / 2, dy: (dstH - dh) / 2, dw, dh };
}

/** A stable 0..1 hash of a cell index, so the entry scatter is the same every load. */
export function hash01(index: number): number {
  let h = Math.imul(index ^ 0x9e3779b9, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return (h >>> 0) / 0x100000000;
}

/** `#RRGGBB` or `rgb(r, g, b)` (as computed style gives it) to bytes; null when unreadable. */
export function rgbOfCss(value: string): Rgb | null {
  const text = value.trim();
  const hex = /^#([0-9a-f]{6})$/i.exec(text);
  if (hex?.[1]) {
    const n = Number.parseInt(hex[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  const fn = /^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/i.exec(text);
  if (fn?.[1] && fn[2] && fn[3]) return [Number(fn[1]), Number(fn[2]), Number(fn[3])];
  return null;
}
