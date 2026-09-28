/**
 * The blend print on the CPU (docs/SITE_DIFFUSION.md §3a, phases C-G): the
 * service's `restyle.blend_planes`, stage for stage - the page with the
 * model's material laid over it everywhere but the page's own marks, and each
 * mark's ground kept in its own print. The reference the GPU
 * print's blend passes (`print-gl.ts`) mirror, checked against the service's
 * planes (`__fixtures__/print-goldens.json`).
 *
 * Marks, the core, the feather and the grounds' shares are integers
 * (`contract.marks`, `contract.protection`, `contract.keep_table`); each
 * ground's move is integer arithmetic on a fixed-point grid (`contract.moved`,
 * phase G); colour is CIELAB in float32 (`print-lab.ts`).
 */

import type { Rect } from './ink-map';
import type { ModelWarp } from './model-warp';
import {
  ENCODE_EDGES,
  inverseRoot,
  labOf,
  lengthOf,
  rgbOfLab,
  SRGB_LINEAR,
  type Lab,
} from './print-lab';
import { upscaleBilinear } from './print-upscale';
import { layerPlanes, type ModelBytes } from './print-warp';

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

/** How many `mask` pixels lie within `radiusX`, `radiusY` of each pixel (a box; nothing outside the frame). */
function boxCount(
  mask: Uint8Array,
  width: number,
  height: number,
  radiusX: number,
  radiusY: number
): Int32Array {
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
}

/** Whether any `mask` pixel lies within `radiusX`, `radiusY`: the mask grown by a box. */
const grown = (mask: Uint8Array, width: number, height: number, radiusX: number, radiusY: number) =>
  Uint8Array.from(boxCount(mask, width, height, radiusX, radiusY), (count) => (count > 0 ? 1 : 0));

/** The feather's reciprocal window: a count of kept pixels becomes the page's weight. */
const areaOf = (reach: Reach) => f32(1 / ((2 * reach.fx + 1) * (2 * reach.fy + 1)));

/** The core (printed as the page) and the page's weight: 1 in the core, the feather outside. */
export function protectionOf(
  found: Uint8Array,
  width: number,
  height: number,
  reach: Reach
): { readonly core: Uint8Array; readonly weight: Float32Array } {
  const core = grown(found, width, height, reach.rx, reach.ry);
  const counts = boxCount(core, width, height, reach.fx, reach.fy);
  const area = areaOf(reach);
  const weight = Float32Array.from(counts, (count, i) => (core[i] ? 1 : f32(count * area)));
  return { core, weight };
}

/**
 * What a layer's feather keeps as the page (phase D): the core, and every
 * pixel within the feather of one the layer maps nothing at - so its material
 * rises from nothing at a warp's edge as it does beside a mark.
 */
export function keptOf(
  core: Uint8Array,
  unmapped: Uint8Array,
  width: number,
  height: number,
  reach: Reach
): Uint8Array {
  const near = nearOf(unmapped, width, height, reach);
  return Uint8Array.from(near, (value, i) => value | core[i]);
}

/** Every pixel within the feather of one a layer maps nothing at. */
export const nearOf = (unmapped: Uint8Array, width: number, height: number, reach: Reach) =>
  grown(unmapped, width, height, reach.fx, reach.fy);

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

/**
 * A pixel's share of the paper's move, in 256ths - the grid of an 8-bit
 * coverage, so a share is an integer every printer holds (`contract.KEEP_STEPS`).
 */
export const KEEP_BITS = 8;
export const KEEP_STEPS = 1 << KEEP_BITS;

/** A colour's luma, read as the grey it prints at. */
const lightOf = (colour: Rgb): number => SRGB_LINEAR[lumaOf(colour[0], colour[1], colour[2])];

/**
 * The luminance a mark contrasts with as well darker as lighter. Paper
 * lighter than this carries type that absorbs it (`contract._EVEN_LIGHT`).
 */
const EVEN_LIGHT = Math.sqrt((1 + FLARE) * FLARE) - FLARE;

/**
 * The end a paper's move scales from: black when its print is no lighter
 * than the paper, white when it is (`contract._toward_black`); without a
 * print, the paper's own side.
 */
const towardBlackOf = (paper: Rgb, printed: Rgb | null): boolean =>
  printed === null ? lightOf(paper) >= EVEN_LIGHT : lightOf(printed) <= lightOf(paper);

/**
 * For each luma, the share of the paper's move a pixel of it takes, in
 * 256ths - `contract.keep_table`. Ink that reads as a mark against the page's
 * paper and the paper it is printed on keeps its bytes; the paper takes the
 * whole move; between, the share that lands a grey of the paper's colour on
 * the straight line from the ink's edge to the paper's print: the straight
 * ramp times p/Y (the move toward black) or (1 - p)/(1 - Y) (toward white).
 */
export function keepTableOf(paper: Rgb, printed: Rgb | null = null): Int32Array {
  const page = lightOf(paper);
  const grounds = printed === null ? [page] : [page, lightOf(printed)];
  const dark = Math.min(...grounds.map((ground) => (ground + FLARE) / MARK_CONTRAST - FLARE));
  const light = Math.max(...grounds.map((ground) => MARK_CONTRAST * (ground + FLARE) - FLARE));
  const towardBlack = towardBlackOf(paper, printed);
  return Int32Array.from(SRGB_LINEAR, (level) => {
    if (level <= dark || level >= light) return 0;
    if (level === page) return KEEP_STEPS;
    const ramp = level < page ? (level - dark) / (page - dark) : (light - level) / (light - page);
    const scale = towardBlack ? page / level : (1 - page) / (1 - level);
    return Math.floor(Math.min(ramp * scale, 1) * KEEP_STEPS + 0.5);
  });
}

/**
 * The move's fixed-point grid (phase G, `contract.GRID_BITS`): linear light
 * in 2^-GRID_BITS steps, the finest grid whose moves fit a signed 32-bit
 * integer, one bit spare - so the GPU's highp int computes them exactly.
 */
export const GRID_BITS = 31 - 1 - KEEP_BITS;
export const GRID_ONE = 2 ** GRID_BITS;

/** A value in [0, 1] on the grid: float64, rounded half up once. */
const onGrid = (value: number): number => Math.floor(value * GRID_ONE + 0.5);

/** Each byte's linear light on the grid (`contract.LIN`). */
export const LIN: Int32Array = Int32Array.from(SRGB_LINEAR, onGrid);
/** Each byte's upper edge on the grid (`contract.EDGES`): a value encodes to the edges below it. */
export const EDGES: Int32Array = Int32Array.from(ENCODE_EDGES, onGrid);
/** Buckets of 2^BUCKET_BITS grid steps hold at most one edge: the least gap's power of two. */
export const BUCKET_BITS = Math.floor(
  Math.log2(Math.min(...Array.from(EDGES.subarray(1), (edge, j) => edge - EDGES[j])))
);
/** Per bucket, the edges below its first value (`contract.COARSE`). */
export const COARSE: Int32Array = (() => {
  const buckets = new Int32Array((GRID_ONE >> BUCKET_BITS) + 1);
  let edges = 0;
  buckets.forEach((_, k) => {
    while (edges < EDGES.length && EDGES[edges] < k * 2 ** BUCKET_BITS) edges += 1;
    buckets[k] = edges;
  });
  return buckets;
})();

/** A grid value (0 to `GRID_ONE`) as a byte: the edges below it, in two lookups. */
export const encodeGrid = (value: number): number => {
  const below = COARSE[value >> BUCKET_BITS];
  return below < EDGES.length && EDGES[below] < value ? below + 1 : below;
};

/**
 * Per channel and byte, where the whole move takes it, on the grid
 * (`contract.move_map`), channel-major: `channel * 256 + byte`. Each channel
 * of linear light scaled toward one end (von Kries): toward black, c x
 * print/paper, where the print is no lighter than the paper; toward white,
 * the same in 1 - c, where it is lighter. A channel at the end it would be
 * scaled from is scaled from the other. Clipped to [0, 1], float64 in the
 * service's order of operations.
 */
export function moveMapOf(paper: Rgb, printed: Rgb): Int32Array {
  const towardBlack = towardBlackOf(paper, printed);
  const map = new Int32Array(3 * 256);
  for (let channel = 0; channel < 3; channel += 1) {
    const page = SRGB_LINEAR[paper[channel]];
    const toned = SRGB_LINEAR[printed[channel]];
    const scaled = towardBlack ? page > 0 : page === 1;
    for (let byte = 0; byte < 256; byte += 1) {
      const level = SRGB_LINEAR[byte];
      const mapped = scaled ? level * (toned / page) : 1 - (1 - level) * ((1 - toned) / (1 - page));
      map[channel * 256 + byte] = onGrid(Math.min(1, Math.max(0, mapped)));
    }
  }
  return map;
}

/** One channel byte moved by its share toward the map (`contract.moved`): integers throughout. */
export const movedByte = (byte: number, channel: number, share: number, map: Int32Array): number =>
  encodeGrid(
    (LIN[byte] * (KEEP_STEPS - share) + map[channel * 256 + byte] * share + KEEP_STEPS / 2) >>
      KEEP_BITS
  );

/**
 * The paper's print: what blank paper prints under a model of `model` at
 * `amount` - the far field's own expression, so the paper a mark keeps
 * prints as blank paper does around it (`restyle.paper_print`).
 */
export function paperPrintOf(model: Lab, paper: Rgb, terms: BlendTerms, amount: number): Rgb {
  const page = labOf(paper[0], paper[1], paper[2]);
  return rgbOfLab(towardLab(page, mixedLab(model, page, terms), amount));
}

/** One ground's move: its print, each luma's share, and the map on the grid. */
export interface GroundMove {
  readonly printed: Rgb;
  readonly keep: Int32Array;
  readonly map: Int32Array;
}

/** The move of a ground of `page` onto its print. */
export const groundMoveOf = (page: Rgb, printed: Rgb): GroundMove => ({
  printed,
  keep: keepTableOf(page, printed),
  map: moveMapOf(page, printed),
});

/** Pixel `at` (a byte offset) of `page` moved by `share`. */
export function movedPixel(page: Uint8Array, at: number, share: number, map: Int32Array): Rgb {
  return [
    movedByte(page[at], 0, share, map),
    movedByte(page[at + 1], 1, share, map),
    movedByte(page[at + 2], 2, share, map),
  ];
}

/** The ground plane's values (`contract.GROUND_ROOT`, `GROUND_NONE`). */
export const GROUND_ROOT = 0;
export const GROUND_NONE = 255;
/** Distinct grounds a frame's plane holds past the root. */
export const MAX_GROUNDS = GROUND_NONE - 1;

/** A ground's tones: the page's under it, and the material's over it (phase G). */
export interface GroundTones {
  readonly page: Rgb;
  readonly material: Rgb;
}

/** Where each pixel's ground is, and each ground's tones (a ground without any keeps its bytes). */
export interface GroundInput {
  readonly plane: Uint8Array;
  readonly tones: ReadonlyMap<number, GroundTones>;
}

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
  /** The DOM's own marks (phase D, `rasteriseMarks`), OR'd into the pixel test; absent: none. */
  readonly domMarks?: Uint8Array | null;
  /** Each pixel's ground and the grounds' tones (phase G); absent: the page is kept as it is. */
  readonly grounds?: GroundInput | null;
}

export interface BlendPlanes {
  readonly marks: Uint8Array;
  readonly core: Uint8Array;
  readonly weight: Float32Array;
  readonly generated: Uint8Array;
  /** The page as kept: each ground in its own print (phases F and G), else the page. */
  readonly kept: Uint8Array;
  readonly rgb: Uint8Array;
}

/** The pixel test's marks, and the DOM's where it names any. */
const withDom = (found: Uint8Array, dom: Uint8Array | null | undefined): Uint8Array =>
  dom ? Uint8Array.from(found, (value, i) => value | dom[i]) : found;

/** Each ground's move, built the first time a pixel asks for it. */
function movesOf<K>(build: (ground: number) => K | null): (ground: number) => K | null {
  const built = new Map<number, K | null>();
  return (ground) => {
    if (!built.has(ground)) built.set(ground, build(ground));
    return built.get(ground) ?? null;
  };
}

export function blendCpu(input: BlendInput): BlendPlanes {
  const { page, width, height } = input;
  const generated = upscaleBilinear(input.model, input.modelWidth, input.modelHeight, {
    width,
    height,
  });
  const found = withDom(marksOf(page, width, height, input.paper), input.domMarks);
  const reach = reachOf({ width, height }, { width: input.modelWidth, height: input.modelHeight });
  const { core, weight } = protectionOf(found, width, height, reach);
  const grounds = input.paper ? (input.grounds ?? null) : null;
  const moveOf = movesOf((ground) => {
    const tones = grounds?.tones.get(ground);
    return tones
      ? groundMoveOf(tones.page, paperPrintOf(labOf(...tones.material), tones.page, input, 1))
      : null;
  });
  const kept = grounds ? new Uint8Array(page.length) : page;
  if (grounds) {
    for (let i = 0; i < width * height; i += 1) {
      const at = i * 3;
      const ground = grounds.plane[i];
      const move = ground === GROUND_NONE ? null : moveOf(ground);
      const share = move ? move.keep[lumaOf(page[at], page[at + 1], page[at + 2])] : 0;
      kept.set(move ? movedPixel(page, at, share, move.map) : page.subarray(at, at + 3), at);
    }
  }
  const rgb = new Uint8Array(width * height * 3);
  for (let i = 0; i < width * height; i += 1) {
    const at = i * 3;
    if (core[i]) {
      rgb.set(kept.subarray(at, at + 3), at);
      continue;
    }
    const pageLab = labOf(page[at], page[at + 1], page[at + 2]);
    const keptLab = grounds ? labOf(kept[at], kept[at + 1], kept[at + 2]) : pageLab;
    const styled = mixedLab(
      labOf(generated[at], generated[at + 1], generated[at + 2]),
      pageLab,
      input
    );
    rgb.set(rgbOfLab(towardLab(keptLab, styled, f32(1 - weight[i]))), at);
  }
  return { marks: found, core, weight, generated, kept, rgb };
}

const mixOf = (a: Lab, b: Lab, wa: number, wb: number): Lab => [
  f32(f32(wa * a[0]) + f32(wb * b[0])),
  f32(f32(wa * a[1]) + f32(wb * b[1])),
  f32(f32(wa * a[2]) + f32(wb * b[2])),
];

/** A texture layer as the print places it: the model's bytes and its warp (phase B). */
export interface PlacedLayer {
  readonly model: ModelBytes;
  readonly warp: ModelWarp;
  /** The material's tone over each ground of the frame (phase G); absent: its grounds keep their bytes. */
  readonly materials?: ReadonlyMap<number, Rgb> | null;
}

/** Where a pixel's material comes from: 0 the current layer alone, 1 the previous alone, 2 both. */
export type LayerCase = 0 | 1 | 2;

/** A pixel's case by its crossfade weights, as compose picks its model. */
export const caseOf = (w0: number, w1: number): LayerCase => (w1 === 0 ? 0 : w0 === 0 ? 1 : 2);

/**
 * A ground's print for each case at this crossfade (phases F and G): the
 * ground under the case's material tone - the two mixed as compose mixes the
 * layers' models - at the case's far-field amount; null where a tone is
 * missing.
 */
export function casePrintsOf(
  materials: readonly [Rgb | null, Rgb | null],
  mix: number,
  page: Rgb,
  terms: BlendTerms
): readonly [Rgb | null, Rgb | null, Rgb | null] {
  const w0 = f32(Math.min(1, Math.max(0, mix)));
  const w1 = f32(1 - w0);
  const [current, previous] = materials.map((tone) => (tone ? labOf(...tone) : null));
  return [
    current ? paperPrintOf(current, page, terms, w0) : null,
    previous ? paperPrintOf(previous, page, terms, w1) : null,
    current && previous
      ? paperPrintOf(mixOf(current, previous, w0, w1), page, terms, f32(w0 + w1))
      : null,
  ];
}

/** A ground's move for each case at this crossfade: its prints, with their shares and maps. */
export const caseMovesOf = (
  materials: readonly [Rgb | null, Rgb | null],
  mix: number,
  page: Rgb,
  terms: BlendTerms
): readonly [GroundMove | null, GroundMove | null, GroundMove | null] =>
  casePrintsOf(materials, mix, page, terms).map((printed) =>
    printed ? groundMoveOf(page, printed) : null
  ) as unknown as readonly [GroundMove | null, GroundMove | null, GroundMove | null];

/** The current layer's crossfade weight in 256ths. */
export const mixStepsOf = (mix: number): number =>
  Math.floor(f32(Math.min(1, Math.max(0, mix))) * KEEP_STEPS + 0.5);

/**
 * A layer's material present across the feather window, in 256ths: the
 * window less its pixels near where the layer maps nothing (`near`, a count),
 * rounded half up. So a kept paper fades to the page's own at a hole as the
 * material around it does.
 */
export const presentOf = (near: number, window: number): number =>
  Math.floor((KEEP_STEPS * (window - near) + (window >> 1)) / window);

/** The material present at a pixel, by its case: the crossfade of the layers' presences. */
export const presenceOf = (
  layerCase: LayerCase,
  current: number,
  previous: number,
  mixSteps: number
): number =>
  layerCase === 0
    ? current
    : layerCase === 1
      ? previous
      : (mixSteps * current + (KEEP_STEPS - mixSteps) * previous + KEEP_STEPS / 2) >> KEEP_BITS;

/** A share scaled by presence, both in 256ths, rounded half up. */
export const presentShare = (share: number, presence: number): number =>
  (share * presence + KEEP_STEPS / 2) >> KEEP_BITS;

/** Each pixel's ground, and each ground's page tone (phase G). */
export interface LayeredGrounds {
  readonly plane: Uint8Array;
  readonly page: ReadonlyMap<number, Rgb>;
}

export interface LayeredBlendInput extends BlendTerms {
  readonly page: Uint8Array;
  readonly width: number;
  readonly height: number;
  readonly paper: Rgb | null;
  readonly domMarks?: Uint8Array | null;
  /** Each pixel's ground and the grounds' page tones; absent: the page is kept as it is. */
  readonly grounds?: LayeredGrounds | null;
  /** The print frame on the page, viewport px. */
  readonly visible: Rect;
  /** The newest layer and the one it fades in over. */
  readonly current: PlacedLayer | null;
  readonly previous: PlacedLayer | null;
  /** 0 = previous only, 1 = current only. */
  readonly mix: number;
}

export interface LayeredBlendPlanes {
  readonly marks: Uint8Array;
  readonly core: Uint8Array;
  /** Per layer (current, previous): 1 where it maps nothing. */
  readonly unmapped: readonly [Uint8Array, Uint8Array];
  /** Per layer: what its feather keeps as the page. */
  readonly keep: readonly [Uint8Array, Uint8Array];
  /** Per layer: within the feather of where it maps nothing (phase F's presence). */
  readonly near: readonly [Uint8Array, Uint8Array];
  /** The page as kept: each ground in its case's print, by presence (phases F and G). */
  readonly kept: Uint8Array;
  readonly rgb: Uint8Array;
}

/**
 * The blend print of warped texture layers (phase D), as the GPU composes
 * it: the core prints the page as kept; elsewhere each layer contributes its
 * crossfade weight times what its own feather leaves, the model's colour
 * mixed by crossfade weight, from the page as kept. The page is kept with
 * each ground in its case's print (phases F and G), each pixel's share scaled
 * by the material present around it. The reach is the current layer's (else
 * the previous one's), as on the GPU.
 */
export function blendLayersCpu(input: LayeredBlendInput): LayeredBlendPlanes {
  const { page, width, height, visible } = input;
  const size = { width, height };
  const found = withDom(marksOf(page, width, height, input.paper), input.domMarks);
  const layers = [input.current, input.previous] as const;
  const reaching = input.current ?? input.previous;
  const planes = layers.map((layer) =>
    layer ? layerPlanes(layer.model, layer.warp, visible, size) : null
  );
  const everywhere = new Uint8Array(width * height).fill(1);
  const unmapped = [planes[0]?.unmapped ?? everywhere, planes[1]?.unmapped ?? everywhere] as const;
  if (!reaching) {
    const nothing = new Uint8Array(width * height);
    return {
      marks: found,
      core: nothing,
      unmapped,
      keep: [nothing, nothing],
      near: [nothing, nothing],
      kept: page.slice(),
      rgb: page.slice(),
    };
  }
  const reach = reachOf(size, reaching.model.size);
  const core = grown(found, width, height, reach.rx, reach.ry);
  const near = [
    nearOf(unmapped[0], width, height, reach),
    nearOf(unmapped[1], width, height, reach),
  ] as const;
  const keep = [
    Uint8Array.from(near[0], (value, i) => value | core[i]),
    Uint8Array.from(near[1], (value, i) => value | core[i]),
  ] as const;
  const counts = keep.map((plane) => boxCount(plane, width, height, reach.fx, reach.fy));
  const nearCounts = near.map((plane) => boxCount(plane, width, height, reach.fx, reach.fy));
  const area = areaOf(reach);
  const window = (2 * reach.fx + 1) * (2 * reach.fy + 1);
  const mix = f32(Math.min(1, Math.max(0, input.mix)));
  const mixSteps = mixStepsOf(mix);
  const grounds = input.paper ? (input.grounds ?? null) : null;
  const movesAt = movesOf((ground) => {
    const tone = grounds?.page.get(ground);
    if (!tone) return null;
    const materials = [
      input.current?.materials?.get(ground) ?? null,
      input.previous?.materials?.get(ground) ?? null,
    ] as const;
    return caseMovesOf(materials, mix, tone, input);
  });
  const kept = page.slice();
  const rgb = new Uint8Array(width * height * 3);
  for (let i = 0; i < width * height; i += 1) {
    const at = i * 3;
    const own = page.subarray(at, at + 3);
    const w0 = unmapped[0][i] ? 0 : mix;
    const w1 = unmapped[1][i] ? 0 : f32(1 - mix);
    const coverage = f32(w0 + w1);
    if (coverage <= 0) {
      rgb.set(own, at);
      continue;
    }
    const layerCase = caseOf(w0, w1);
    const ground = grounds ? grounds.plane[i] : GROUND_NONE;
    const move = ground === GROUND_NONE ? null : (movesAt(ground)?.[layerCase] ?? null);
    if (move) {
      const presence = presenceOf(
        layerCase,
        presentOf(nearCounts[0][i], window),
        presentOf(nearCounts[1][i], window),
        mixSteps
      );
      const share = presentShare(move.keep[lumaOf(own[0], own[1], own[2])], presence);
      kept.set(movedPixel(page, at, share, move.map), at);
    }
    if (core[i]) {
      rgb.set(kept.subarray(at, at + 3), at);
      continue;
    }
    const labOfLayer = (index: 0 | 1): Lab => {
      const bytes = planes[index]?.rgb;
      return bytes ? labOf(bytes[at], bytes[at + 1], bytes[at + 2]) : [0, 0, 0];
    };
    // One layer: its own reading. Two: their crossfade, whose weights sum to one.
    const model: Lab =
      w1 === 0
        ? labOfLayer(0)
        : w0 === 0
          ? labOfLayer(1)
          : mixOf(labOfLayer(0), labOfLayer(1), w0, w1);
    const left = (index: 0 | 1) => f32(1 - f32(counts[index][i] * area));
    const amount = f32(f32(w0 * left(0)) + f32(w1 * left(1)));
    const pageLab = labOf(own[0], own[1], own[2]);
    const keptLab = move ? labOf(kept[at], kept[at + 1], kept[at + 2]) : pageLab;
    rgb.set(rgbOfLab(towardLab(keptLab, mixedLab(model, pageLab, input), amount)), at);
  }
  return { marks: found, core, unmapped, keep, near, kept, rgb };
}
