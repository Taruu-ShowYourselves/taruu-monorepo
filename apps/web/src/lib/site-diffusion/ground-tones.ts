/**
 * Each ground's tones (docs/SITE_DIFFUSION.md §3a, phase G): what the page
 * shows under a ground and what the material lays over it, measured once per
 * texture on the model's grid - the service's `contract.measure_tones` and
 * `contract.tones_of`, integer for integer - and, for the print clock, the
 * same tones by ground key, so a display frame's grounds find theirs.
 */

import type { GroundBox } from './ink-map';
import { ROOT_GROUND } from './ink-scan';
import {
  CONTRAST_PARTNERS,
  GROUND_NONE,
  GROUND_ROOT,
  lumaOf,
  type GroundTones,
  type Rgb,
} from './print-blend';

/** A frame's or a grid's size. */
export interface GridSize {
  readonly width: number;
  readonly height: number;
}

/**
 * Along one axis, the cells a span [start, end) of `size` px covers when
 * `size` px are `cells` cells: whole from and to, touched from and to, each
 * half-open (`contract._covered`).
 */
function coveredOf(start: number, end: number, size: number, cells: number) {
  const from = Math.max(0, start);
  const to = Math.min(size, end);
  if (to <= from) return { whole: [0, 0], touched: [0, 0] } as const;
  return {
    whole: [Math.ceil((from * cells) / size), Math.floor((to * cells) / size)],
    touched: [Math.floor((from * cells) / size), Math.ceil((to * cells) / size)],
  } as const;
}

/**
 * The DOM's grounds on a grid of the frame (`contract.footprint_plane`): a
 * grid pixel takes a ground only where the whole of the frame it covers is
 * that ground, and is no ground where it covers more than one, so no
 * resampling within a pixel's footprint mixes a foreign ground into its
 * tone. In paint order, a box sets the pixels it covers whole and mixes the
 * ones it touches that were another ground.
 */
export function footprintPlaneOf(
  frame: GridSize,
  grid: GridSize,
  grounds: readonly GroundBox[]
): Uint8Array {
  const plane = new Uint8Array(grid.width * grid.height).fill(GROUND_ROOT);
  for (const [index, x, y, w, h] of grounds) {
    const cols = coveredOf(x, x + w, frame.width, grid.width);
    const rows = coveredOf(y, y + h, frame.height, grid.height);
    for (let row = rows.touched[0]; row < rows.touched[1]; row += 1) {
      for (let col = cols.touched[0]; col < cols.touched[1]; col += 1) {
        const at = row * grid.width + col;
        if (plane[at] !== index) plane[at] = GROUND_NONE;
      }
    }
    for (let row = rows.whole[0]; row < rows.whole[1]; row += 1) {
      plane.fill(index, row * grid.width + cols.whole[0], row * grid.width + cols.whole[1]);
    }
  }
  return plane;
}

/** Per target pixel along one axis, the source pixel under its centre: ⌊(2x + 1) S / 2T⌋. */
export const nearestAxis = (source: number, target: number): Int32Array =>
  Int32Array.from({ length: target }, (_, x) => Math.floor(((2 * x + 1) * source) / (2 * target)));

/** `values` (`channels` per pixel, `width` x `height`) read at `size`, nearest (`contract.nearest`). */
export function nearestOf(
  values: Uint8Array,
  width: number,
  height: number,
  channels: number,
  size: { readonly width: number; readonly height: number }
): Uint8Array {
  if (size.width === width && size.height === height) return values;
  const rows = nearestAxis(height, size.height);
  const cols = nearestAxis(width, size.width);
  const out = new Uint8Array(size.width * size.height * channels);
  let at = 0;
  for (let y = 0; y < size.height; y += 1) {
    const row = rows[y] * width;
    for (let x = 0; x < size.width; x += 1) {
      const from = (row + cols[x]) * channels;
      for (let c = 0; c < channels; c += 1) out[at++] = values[from + c];
    }
  }
  return out;
}

/**
 * Each pixel's 3 x 3 least and greatest (edges held) of `values`, rows then
 * columns - the same as the window's own, in one pass each way.
 */
function extremesOf(values: Uint8Array, width: number, height: number) {
  const rowLow = new Uint8Array(width * height);
  const rowHigh = new Uint8Array(width * height);
  for (let y = 0; y < height; y += 1) {
    const start = y * width;
    for (let x = 0; x < width; x += 1) {
      const at = start + x;
      const left = values[x > 0 ? at - 1 : at];
      const own = values[at];
      const right = values[x < width - 1 ? at + 1 : at];
      rowLow[at] = Math.min(left, own, right);
      rowHigh[at] = Math.max(left, own, right);
    }
  }
  const low = new Uint8Array(width * height);
  const high = new Uint8Array(width * height);
  for (let y = 0; y < height; y += 1) {
    const up = y > 0 ? -width : 0;
    const down = y < height - 1 ? width : 0;
    for (let at = y * width, end = at + width; at < end; at += 1) {
      low[at] = Math.min(rowLow[at + up], rowLow[at], rowLow[at + down]);
      high[at] = Math.max(rowHigh[at + up], rowHigh[at], rowHigh[at + down]);
    }
  }
  return { low, high };
}

/** The edge marks (`contract.marks` without a paper): a 3 x 3 neighbourhood spanning a mark's contrast. */
export function edgeMarksOf(rgb: Uint8Array, width: number, height: number): Uint8Array {
  const luma = new Uint8Array(width * height);
  for (let i = 0; i < luma.length; i += 1) {
    luma[i] = lumaOf(rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2]);
  }
  const { low, high } = extremesOf(luma, width, height);
  const marks = new Uint8Array(width * height);
  for (let i = 0; i < marks.length; i += 1) marks[i] = high[i] >= CONTRAST_PARTNERS[low[i]] ? 1 : 0;
  return marks;
}

/** Pixels whose 3 x 3 of the plane (edges held) is all their own ground (`contract.interior`). */
export function interiorOf(plane: Uint8Array, width: number, height: number): Uint8Array {
  const { low, high } = extremesOf(plane, width, height);
  const inside = new Uint8Array(width * height);
  for (let i = 0; i < inside.length; i += 1) {
    inside[i] = low[i] === plane[i] && high[i] === plane[i] ? 1 : 0;
  }
  return inside;
}

/** A histogram's lower median value; -1 when it is empty (`contract.lower_median`). */
function lowerMedian(counts: Uint32Array, from: number): number {
  let total = 0;
  for (let v = 0; v < 256; v += 1) total += counts[from + v];
  if (total === 0) return -1;
  const rank = Math.floor((total - 1) / 2);
  let seen = 0;
  for (let v = 0; v < 256; v += 1) {
    seen += counts[from + v];
    if (seen > rank) return v;
  }
  return 255;
}

/**
 * Each ground's tone (`contract.ground_tones`): the per-channel lower median
 * of its pixels that are not `excluded`, for every ground with any; none for
 * pixels of no ground. One pass, counted.
 */
export function groundTonesOf(
  rgb: Uint8Array,
  plane: Uint8Array,
  excluded: Uint8Array
): Map<number, Rgb> {
  let last = 0;
  for (let i = 0; i < plane.length; i += 1) {
    if (plane[i] !== GROUND_NONE && plane[i] > last) last = plane[i];
  }
  const counts = new Uint32Array((last + 1) * 768);
  const seen = new Uint8Array(256);
  plane.forEach((ground, i) => {
    if (excluded[i] || ground === GROUND_NONE) return;
    seen[ground] = 1;
    const from = ground * 768;
    counts[from + rgb[i * 3]] += 1;
    counts[from + 256 + rgb[i * 3 + 1]] += 1;
    counts[from + 512 + rgb[i * 3 + 2]] += 1;
  });
  const tones = new Map<number, Rgb>();
  seen.forEach((any, ground) => {
    if (!any) return;
    const from = ground * 768;
    tones.set(ground, [
      lowerMedian(counts, from),
      lowerMedian(counts, from + 256),
      lowerMedian(counts, from + 512),
    ]);
  });
  return tones;
}

/** A frame's dominant tone: each channel's lower median over every pixel (`contract.whole_tone`). */
export function wholeToneOf(rgb: Uint8Array): Rgb {
  const counts = new Uint32Array(768);
  for (let i = 0; i < rgb.length; i += 3) {
    counts[rgb[i]] += 1;
    counts[256 + rgb[i + 1]] += 1;
    counts[512 + rgb[i + 2]] += 1;
  }
  return [lowerMedian(counts, 0), lowerMedian(counts, 256), lowerMedian(counts, 512)];
}

/** One texture's measurement: each ground's page and material tones, and both frames' whole tones. */
export interface MeasuredTones {
  readonly page: ReadonlyMap<number, Rgb>;
  readonly material: ReadonlyMap<number, Rgb>;
  readonly wholePage: Rgb;
  readonly wholeMaterial: Rgb;
}

/** A frame of RGB bytes and its size. */
export interface RgbFrame {
  readonly rgb: Uint8Array;
  readonly width: number;
  readonly height: number;
}

/**
 * `page` and its grounds' footprint `plane` on the model's grid, `material`
 * at its own size (`contract.measure_tones`): each ground's tone over its
 * grid pixels that are neither edge marks nor beside another ground or a
 * mixed pixel, and over the material's pixels whose nearest grid pixel is
 * one of those.
 */
export function measureTones(page: RgbFrame, plane: Uint8Array, material: RgbFrame): MeasuredTones {
  const edges = edgeMarksOf(page.rgb, page.width, page.height);
  const inside = interiorOf(plane, page.width, page.height);
  const excluded = new Uint8Array(edges.length);
  for (let i = 0; i < excluded.length; i += 1) excluded[i] = edges[i] || !inside[i] ? 1 : 0;
  const size = { width: material.width, height: material.height };
  return {
    page: groundTonesOf(page.rgb, plane, excluded),
    material: groundTonesOf(
      material.rgb,
      nearestOf(plane, page.width, page.height, 1, size),
      nearestOf(excluded, page.width, page.height, 1, size)
    ),
    wholePage: wholeToneOf(page.rgb),
    wholeMaterial: wholeToneOf(material.rgb),
  };
}

const clampByte = (value: number) => Math.min(255, Math.max(0, value));

/** The material's tone where none was measured: the page's, shifted by the whole frames' difference. */
const shiftedOf = (tone: Rgb, wholePage: Rgb, wholeMaterial: Rgb): Rgb => [
  clampByte(tone[0] + wholeMaterial[0] - wholePage[0]),
  clampByte(tone[1] + wholeMaterial[1] - wholePage[1]),
  clampByte(tone[2] + wholeMaterial[2] - wholePage[2]),
];

/**
 * Each ground's tones for a print (`contract.tones_of`): a ground the page
 * was not measured on reads as the root, a root not measured as the whole
 * frames; a material not measured over a measured ground falls back to the
 * page's tone shifted by the whole frames' difference.
 */
export function tonesOf(
  measured: MeasuredTones,
  grounds: Iterable<number>
): Map<number, GroundTones> {
  const materialOf = (ground: number, page: Rgb): Rgb =>
    measured.material.get(ground) ?? shiftedOf(page, measured.wholePage, measured.wholeMaterial);
  const rootPage = measured.page.get(GROUND_ROOT) ?? measured.wholePage;
  const root = { page: rootPage, material: materialOf(GROUND_ROOT, rootPage) };
  const out = new Map<number, GroundTones>();
  for (const ground of grounds) {
    const page = measured.page.get(ground);
    out.set(ground, page ? { page, material: materialOf(ground, page) } : root);
  }
  return out;
}

/** One texture's measurement by ground key, as the print clock keeps it. */
export interface KeyedTones {
  readonly page: ReadonlyMap<string, Rgb>;
  readonly material: ReadonlyMap<string, Rgb>;
  readonly wholePage: Rgb;
  readonly wholeMaterial: Rgb;
}

/** A measurement's grounds by key: `keys[i]` is ground `i`'s; the root's always, if only as the whole frame. */
export function keyedOf(measured: MeasuredTones, keys: readonly string[]): KeyedTones {
  const byKey = (tones: ReadonlyMap<number, Rgb>) =>
    new Map(
      Array.from(tones, ([ground, tone]) => [keys[ground], tone] as const).filter(
        (entry): entry is readonly [string, Rgb] => entry[0] !== undefined
      )
    );
  const page = byKey(measured.page);
  if (!page.has(ROOT_GROUND)) page.set(ROOT_GROUND, measured.wholePage);
  return {
    page,
    material: byKey(measured.material),
    wholePage: measured.wholePage,
    wholeMaterial: measured.wholeMaterial,
  };
}

/** A display frame's grounds with their tones: each index's page tone and each layer's material. */
export interface FrameTones {
  readonly page: ReadonlyMap<number, Rgb>;
  readonly materials: readonly [ReadonlyMap<number, Rgb> | null, ReadonlyMap<number, Rgb> | null];
}

/**
 * A display frame's ground tones (phase G): each ground `i` (key `keys[i]`)
 * reads its page tone from `page` - the measurement of its key sent latest -
 * and each layer's material from that layer's own measurement, else the
 * layer's shift of the page tone. A key never measured reads as the root.
 */
export function frameTonesOf(
  keys: readonly string[],
  page: ReadonlyMap<string, Rgb>,
  layers: readonly [KeyedTones | null, KeyedTones | null]
): FrameTones {
  const rootPage = page.get(ROOT_GROUND);
  const pageOf = new Map<number, Rgb>();
  const known = new Map<number, string>();
  keys.forEach((key, ground) => {
    const tone = page.get(key);
    if (tone) {
      pageOf.set(ground, tone);
      known.set(ground, key);
    } else if (rootPage) {
      pageOf.set(ground, rootPage);
      known.set(ground, ROOT_GROUND);
    }
  });
  const materialsOf = (layer: KeyedTones | null) => {
    if (!layer) return null;
    const materials = new Map<number, Rgb>();
    known.forEach((key, ground) => {
      const tone = pageOf.get(ground) as Rgb;
      materials.set(
        ground,
        layer.material.get(key) ?? shiftedOf(tone, layer.wholePage, layer.wholeMaterial)
      );
    });
    return materials;
  };
  return {
    page: pageOf,
    materials: [materialsOf(layers[0]), materialsOf(layers[1])],
  };
}
