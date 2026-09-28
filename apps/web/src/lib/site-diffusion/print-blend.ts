/**
 * The blend print on the CPU (docs/SITE_DIFFUSION.md §3a, phases C-F): the
 * service's `restyle.blend_planes`, stage for stage - the page with the
 * model's material laid over it everywhere but the page's own marks, and the
 * paper around those marks in the material's tone. The reference the GPU
 * print's blend passes (`print-gl.ts`) mirror, checked against the service's
 * planes (`__fixtures__/print-goldens.json`).
 *
 * Marks, the core, the feather and the paper's shares are integers
 * (`contract.marks`, `contract.protection`, `contract.keep_table`); the
 * paper's move is a table of bytes (`contract.tone_table`); colour is CIELAB
 * in float32 (`print-lab.ts`).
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
 * For each luma, the share of the paper's move a pixel of it takes, in
 * 256ths - `contract.keep_table`. Ink that reads as a mark against the page's
 * paper and every paper it is printed on keeps its bytes; the paper takes the
 * whole move; between, the share that lands a grey of the paper's colour on
 * the straight line from the ink's edge to the paper's print: the straight
 * ramp times p/Y (paper ink absorbs) or (1 - p)/(1 - Y) (dark paper).
 */
export function keepTableOf(paper: Rgb, prints: readonly Rgb[] = []): Int32Array {
  const page = lightOf(paper);
  const grounds = [page, ...prints.map(lightOf)];
  const dark = Math.min(...grounds.map((ground) => (ground + FLARE) / MARK_CONTRAST - FLARE));
  const light = Math.max(...grounds.map((ground) => MARK_CONTRAST * (ground + FLARE) - FLARE));
  const absorbs = page >= EVEN_LIGHT;
  return Int32Array.from(SRGB_LINEAR, (level) => {
    if (level <= dark || level >= light) return 0;
    if (level === page) return KEEP_STEPS;
    const ramp = level < page ? (level - dark) / (page - dark) : (light - level) / (light - page);
    const scale = absorbs ? page / level : (1 - page) / (1 - level);
    return Math.floor(Math.min(ramp * scale, 1) * KEEP_STEPS + 0.5);
  });
}

/** Rows of a tone table's channel plane: one per share, 0 to `KEEP_STEPS`. */
export const TONE_ROWS = KEEP_STEPS + 1;
/** One channel's plane: a row of 256 bytes per share. */
export const TONE_PLANE = TONE_ROWS * 256;

/** Whether type on this paper absorbs it: the paper is the light end (`contract._absorbs`). */
export const absorbsOf = (paper: Rgb): boolean => lightOf(paper) >= EVEN_LIGHT;

/**
 * One channel's plane of `contract.tone_table`: per share, per byte, the byte
 * it prints, indexed `share * 256 + byte`. The channel of linear light scaled
 * toward the paper's dark end (von Kries): c x print/paper on paper ink
 * absorbs, the same in 1 - c on dark paper; a channel at the end it would be
 * scaled from is scaled from the other. Clipped to [0, 1], a pixel moved by
 * its share. Float64 in the service's order of operations, encoded by
 * counting edges below - the same bytes. It depends on the channel's paper
 * and print bytes and the paper's side alone, so a printer keeps it by those.
 */
export function toneChannelOf(paper: number, printed: number, absorbs: boolean): Uint8Array {
  const plane = new Uint8Array(TONE_PLANE);
  const page = SRGB_LINEAR[paper];
  const toned = SRGB_LINEAR[printed];
  const scaled = absorbs ? page > 0 : page === 1;
  for (let byte = 0; byte < 256; byte += 1) {
    const level = SRGB_LINEAR[byte];
    const mapped = Math.min(
      1,
      Math.max(0, scaled ? level * (toned / page) : 1 - (1 - level) * ((1 - toned) / (1 - page)))
    );
    // The moved value runs monotonically from the byte toward its mapping,
    // so its edge count is walked from the last one rather than searched.
    let edges = byte;
    for (let share = 0; share <= KEEP_STEPS; share += 1) {
      const moved = level + (share / KEEP_STEPS) * (mapped - level);
      while (edges < ENCODE_EDGES.length && ENCODE_EDGES[edges] < moved) edges += 1;
      while (edges > 0 && ENCODE_EDGES[edges - 1] >= moved) edges -= 1;
      plane[share * 256 + byte] = edges;
    }
  }
  return plane;
}

/** `contract.tone_table`: the three channel planes end to end, channel-major. */
export function toneTableOf(paper: Rgb, printed: Rgb): Uint8Array {
  const absorbs = absorbsOf(paper);
  const table = new Uint8Array(3 * TONE_PLANE);
  for (let channel = 0; channel < 3; channel += 1) {
    table.set(toneChannelOf(paper[channel], printed[channel], absorbs), channel * TONE_PLANE);
  }
  return table;
}

/**
 * The paper's print: what blank paper prints under a model of `model` at
 * `amount` - the far field's own expression, so the paper a mark keeps
 * prints as blank paper does around it (`restyle.paper_print`).
 */
export function paperPrintOf(model: Lab, paper: Rgb, terms: BlendTerms, amount: number): Rgb {
  const page = labOf(paper[0], paper[1], paper[2]);
  return rgbOfLab(towardLab(page, mixedLab(model, page, terms), amount));
}

/** The paper's move for one print: each luma's share, and each share's bytes. */
export interface PaperTone {
  readonly printed: Rgb;
  readonly keep: Int32Array;
  readonly table: Uint8Array;
}

export const paperToneOf = (paper: Rgb, printed: Rgb): PaperTone => ({
  printed,
  keep: keepTableOf(paper, [printed]),
  table: toneTableOf(paper, printed),
});

/** Pixel `at` (a byte offset) as kept: each channel looked up at the share. */
export function retoned(page: Uint8Array, at: number, share: number, table: Uint8Array): Rgb {
  const row = share * 256;
  return [
    table[row + page[at]],
    table[TONE_PLANE + row + page[at + 1]],
    table[2 * TONE_PLANE + row + page[at + 2]],
  ];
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
  /** The material's dominant tone (phase F, the texture's header); absent: the paper stays. */
  readonly tone?: Rgb | null;
}

export interface BlendPlanes {
  readonly marks: Uint8Array;
  readonly core: Uint8Array;
  readonly weight: Float32Array;
  readonly generated: Uint8Array;
  /** The page as kept: its paper in the paper's print (phase F), else the page. */
  readonly kept: Uint8Array;
  readonly rgb: Uint8Array;
}

/** The pixel test's marks, and the DOM's where it names any. */
const withDom = (found: Uint8Array, dom: Uint8Array | null | undefined): Uint8Array =>
  dom ? Uint8Array.from(found, (value, i) => value | dom[i]) : found;

export function blendCpu(input: BlendInput): BlendPlanes {
  const { page, width, height } = input;
  const generated = upscaleBilinear(input.model, input.modelWidth, input.modelHeight, {
    width,
    height,
  });
  const found = withDom(marksOf(page, width, height, input.paper), input.domMarks);
  const reach = reachOf({ width, height }, { width: input.modelWidth, height: input.modelHeight });
  const { core, weight } = protectionOf(found, width, height, reach);
  const tone =
    input.paper && input.tone
      ? paperToneOf(input.paper, paperPrintOf(labOf(...input.tone), input.paper, input, 1))
      : null;
  const kept = tone ? new Uint8Array(page.length) : page;
  if (tone) {
    for (let at = 0; at < page.length; at += 3) {
      const share = tone.keep[lumaOf(page[at], page[at + 1], page[at + 2])];
      kept.set(retoned(page, at, share, tone.table), at);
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
    const keptLab = tone ? labOf(kept[at], kept[at + 1], kept[at + 2]) : pageLab;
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
  /** The material's dominant tone (phase F); absent: the paper stays under this layer. */
  readonly tone?: Rgb | null;
}

/** Where a pixel's material comes from: 0 the current layer alone, 1 the previous alone, 2 both. */
export type LayerCase = 0 | 1 | 2;

/** A pixel's case by its crossfade weights, as compose picks its model. */
export const caseOf = (w0: number, w1: number): LayerCase => (w1 === 0 ? 0 : w0 === 0 ? 1 : 2);

/**
 * The paper's print for each case at this crossfade (phase F): blank paper
 * under the case's tone - the two mixed as compose mixes the layers' models -
 * at the case's far-field amount; null where a tone is missing.
 */
export function casePrintsOf(
  tones: readonly [Rgb | null, Rgb | null],
  mix: number,
  paper: Rgb,
  terms: BlendTerms
): readonly [Rgb | null, Rgb | null, Rgb | null] {
  const w0 = f32(Math.min(1, Math.max(0, mix)));
  const w1 = f32(1 - w0);
  const [current, previous] = tones.map((tone) => (tone ? labOf(...tone) : null));
  return [
    current ? paperPrintOf(current, paper, terms, w0) : null,
    previous ? paperPrintOf(previous, paper, terms, w1) : null,
    current && previous
      ? paperPrintOf(mixOf(current, previous, w0, w1), paper, terms, f32(w0 + w1))
      : null,
  ];
}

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

export interface LayeredBlendInput extends BlendTerms {
  readonly page: Uint8Array;
  readonly width: number;
  readonly height: number;
  readonly paper: Rgb | null;
  readonly domMarks?: Uint8Array | null;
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
  /** The page as kept: its paper in each case's print, by presence (phase F). */
  readonly kept: Uint8Array;
  readonly rgb: Uint8Array;
}

/**
 * The blend print of warped texture layers (phase D), as the GPU composes
 * it: the core prints the page as kept; elsewhere each layer contributes its
 * crossfade weight times what its own feather leaves, the model's colour
 * mixed by crossfade weight, from the page as kept. The page is kept with
 * its paper in its case's print (phase F), each pixel's share scaled by the
 * material present around it. The reach is the current layer's (else the
 * previous one's), as on the GPU.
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
  const { paper } = input;
  const tones = paper
    ? casePrintsOf(
        [input.current?.tone ?? null, input.previous?.tone ?? null],
        mix,
        paper,
        input
      ).map((printed) => (printed ? paperToneOf(paper, printed) : null))
    : [null, null, null];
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
    const tone = tones[layerCase];
    if (tone) {
      const presence = presenceOf(
        layerCase,
        presentOf(nearCounts[0][i], window),
        presentOf(nearCounts[1][i], window),
        mixSteps
      );
      const share = presentShare(tone.keep[lumaOf(own[0], own[1], own[2])], presence);
      kept.set(retoned(page, at, share, tone.table), at);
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
    const keptLab = tone ? labOf(kept[at], kept[at + 1], kept[at + 2]) : pageLab;
    rgb.set(rgbOfLab(towardLab(keptLab, mixedLab(model, pageLab, input), amount)), at);
  }
  return { marks: found, core, unmapped, keep, near, kept, rgb };
}
