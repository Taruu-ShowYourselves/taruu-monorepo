/**
 * The presenter (docs/REAL_TIME_DIFFUSION_UI.md §7): one WebGL2 canvas that
 * shows model keyframes and nothing else. Keyframes live as layers of one
 * texture array at the frame size; each fragment maps display -> document
 * (scroll) and takes a convex combination of the frames covering it - weight
 * 1 inside a frame's clip, a crossfade as two layers weighted (1 - t), t.
 *
 * The pose layer (docs/RTD_ANIMATION.md §4) moves and reprints posed
 * elements' pixels: a point inside a posed body's moved image reads the body
 * point it shows; a point the body left reads the surface just past the
 * body's nearest edge, mirrored in; each layer's pixels in the element's box
 * go through the palette map from the palette that layer was painted in (at
 * rest, or the painted state's variant) to the pose's. Nothing but keyframes
 * is uploaded; a pixel no frame covers presents nothing.
 */

import type { HandoffPose } from '../engine/motion/handoff';
import type { Rgb } from '../engine/motion/mix';
import type { Affine } from '../engine/motion/palette';
import type { Rect } from '../layout';
import {
  createFadeMap,
  FADE_ENTRY_BITS,
  FADE_ENTRY_LIMIT,
  fadeLayout,
  type FadeCell,
} from './fade-map';
import { createLabelMap, labelLayout, type LabelGlyph, type LabelLayout } from './label-map';
import { LABEL_GROUPS } from './labels';
import { RUNTIME } from './limits';
import { COMPOSITE_ALPHA, createRiso, type ShownPrint } from './riso';

/** A held keyframe: a layer of the array. */
export interface Held {
  readonly layer: number;
}

/**
 * A frame on screen: its layer, its rect and clip in document model px, its
 * weight. A covering frame (an overlay root, §13.6) is measured from the
 * viewport's top-left, is not lifted, and covers its pixels wholly: where it
 * lies nothing under it is combined in.
 */
export interface Shown {
  readonly held: Held;
  readonly rect: Rect;
  readonly clip: { readonly top: number; readonly bottom: number };
  readonly weight: number;
  readonly covers?: boolean;
  /** A painted state's variant (§13.5): its posed elements map from the variant's palette. */
  readonly variant?: boolean;
  /**
   * A before frame (docs/RTD_ANIMATION.md §4): its section painted with the
   * entrance rows unprinted, read only under a row's body, where the row rests.
   */
  readonly before?: boolean;
  /** The handoff's stage (docs/RTD_ANIMATION.md §4): under the site layer, drawn where its lag puts it. */
  readonly stage?: boolean;
  /**
   * Where it stacks (docs/RTD_ENGINES.md §10): the document at 0, each
   * overlay root above by its place in the registry. The higher is drawn.
   */
  readonly stack: number;
}

/**
 * The frames in the order the shader reads them: the highest stack first,
 * since the first covering frame over a pixel is the pixel; within a stack,
 * the order given (a predecessor before the successor crossfading over it).
 */
export const drawOrder = (frames: readonly Shown[]): Shown[] =>
  [...frames].sort((a, b) => b.stack - a.stack);

/**
 * A posed element: its body (what moves) and its box (where its palette
 * prints), in model px of its space, the move about the body's centre, and
 * the palette maps for the layers painted at rest and in its variant.
 */
export interface ShownPose {
  readonly space: 'document' | 'viewport';
  /** Moved within its body only (an entrance's row rising into place): what enters from outside is what lies under it. */
  readonly clip: boolean;
  /** Its paper, code values: what lies under it where no before frame is held. */
  readonly paper: Rgb;
  /** 1 the element, 0 what lies under it (the site's `opacity`). */
  readonly opacity: number;
  /** Every before frame over its body is held: what lies under it is the model's painting of it. */
  readonly underlay: boolean;
  readonly body: Rect;
  readonly box: Rect;
  readonly move: {
    readonly x: number;
    readonly y: number;
    readonly scale: number;
    /** Degrees. */
    readonly rotate: number;
  };
  readonly rest: Affine;
  readonly variant: Affine;
}

/**
 * The handoff drawn (docs/RTD_ANIMATION.md §4): the stage lowered by its
 * lag, the site layer scaled about its pivot over it, the site layer's
 * shadow on the stage in `shade`; where the stage leaves a gap above the
 * layer, the bare strip about `siteTop` as its frames painted it, folded.
 */
export interface ShownHandoff {
  readonly pose: HandoffPose;
  readonly shade: Rgb;
  readonly siteTop: number;
  /** The bare strip about `siteTop` the stage's frames hold painted: above it, and below it past their clip. */
  readonly bare: { readonly above: number; readonly below: number };
}

export interface Scene {
  /** The document's top-left on screen, model px. */
  readonly scroll: { readonly x: number; readonly y: number };
  /** The viewport in model px. */
  readonly viewport: { readonly width: number; readonly height: number };
  readonly frames: readonly Shown[];
  /** Ranked: the presenter's budget takes the first (`poses`). */
  readonly poses: readonly ShownPose[];
  /** The handoff while it runs; none, every document frame is where it scrolls. */
  readonly handoff: ShownHandoff | null;
  /** The ambient loops in view, up to `RUNTIME.present.loops`. */
  readonly loops: readonly ShownLoop[];
  /** Each fade entry's factor this frame: the product of its animated fades' values; one missing is 1. */
  readonly fadePulse: readonly number[];
  /** Each labelled glyph's groups' phases this frame, in `ShownFades.labels`' order; below nought, each stroke's own opacity. */
  readonly labelPhase: readonly (readonly number[])[];
  /** The stretch columns in view at their scales this frame, up to `RUNTIME.present.stretches`. */
  readonly stretches: readonly ShownStretch[];
  /** The live print over the composite (§13.2a); none: the composite is presented as it is. */
  readonly print: ShownPrint | null;
}

/**
 * A stretch column drawn (docs/RTD_ANIMATION.md §4): where a document
 * pixel lies in `[x0, x1)` and in the band from `foot` up to `top` grown by
 * `scale` about the foot, above `clip`, the document is read again at the
 * point the scale moves it from, if that lies above `clip` too, and that
 * read, where it stands off `paper` past the fades' gate, lays over the
 * pixel.
 */
export interface ShownStretch {
  readonly x0: number;
  readonly x1: number;
  readonly foot: number;
  readonly top: number;
  readonly clip: number;
  readonly paper: Rgb;
  readonly scale: number;
}

/**
 * An ambient loop drawn (docs/RTD_ANIMATION.md §4): a palette map of what
 * shows - `map` is its whole effect - under a weight, `weight` inside the
 * disc of radius `outer` about `centre`, less the disc of radius `inner`
 * (none below zero), anti-aliased over a pixel at each edge. It reads where
 * the pixel reads, in its space; while the handoff runs, on its own layer.
 */
export interface ShownLoop {
  readonly space: 'document' | 'viewport';
  readonly layer: 'stage' | 'site' | 'any';
  readonly centre: { readonly x: number; readonly y: number };
  readonly inner: number;
  readonly outer: number;
  readonly weight: number;
  readonly map: Affine;
  /** The sheer its element lies under, by index (0 none): its weight takes the sheer's share at each pixel. */
  readonly sheer: number;
}

/**
 * The fades (docs/RTD_ANIMATION.md §4): the document's cells of `cell`
 * model px, drawn from `cells` in their order, each table entry an ink map
 * and the paper it fades toward (entry 0 is none); a fade acts only where
 * a pixel stands `gate.from` code values off its paper, whole from
 * `gate.to`.
 */
export interface ShownFades {
  readonly cell: number;
  readonly width: number;
  readonly height: number;
  readonly cells: readonly FadeCell[];
  readonly entries: readonly { readonly map: Affine; readonly paper: Rgb }[];
  /** The sheers cells lie under, by index from 1: each one's box, alpha and ramps (`Sheer`). */
  readonly sheers: readonly {
    readonly rect: Rect;
    readonly alpha: number;
    readonly feather: { readonly x: number; readonly y: number };
  }[];
  /** The labelled glyphs: each one's strokes over its box, and the table entry whose cells it labels. */
  readonly labels: readonly { readonly entry: number; readonly glyph: LabelGlyph }[];
  readonly gate: { readonly from: number; readonly to: number };
}

export interface Presenter {
  /**
   * Sets the frame size and holds as many layers of it as the byte budget
   * allows; every held keyframe is released.
   */
  allocate(width: number, height: number, budgetBytes: number): void;
  /** Layers the array holds: how many keyframes can be held at once. */
  capacity(): number;
  /** Holds a keyframe up to the frame size (a smaller one is mapped over its rect); null when no layer is free. */
  upload(bitmap: ImageBitmap): Held | null;
  release(held: Held): void;
  resize(width: number, height: number): void;
  draw(scene: Scene): void;
  /** Draws the fades' map and table, held until the next; none clears them. */
  fades(fades: ShownFades | null): void;
  /** Holds a live texture in its slot (§13.2a). */
  texture(slot: 0 | 1, source: TexImageSource): void;
  /** The last composite downsampled to `width` across, RGBA rows top first: what a live texture is asked of. */
  sample(width: number): Promise<{ rgba: Uint8Array; width: number; height: number } | null>;
  /** Elements it poses at once: `RUNTIME.present.poses`, or fewer where the device's uniforms hold fewer. */
  readonly poses: number;
}

const { layersMax: LAYERS } = RUNTIME.present;
/** Bytes a layer takes: RGBA8. */
const BYTES_PER_PIXEL = 4;

const VERTEX = `#version 300 es
out vec2 display;
void main() {
  vec2 corner = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  display = vec2(corner.x, 1.0 - corner.y);
  gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0);
}`;

/** Uniform vectors the shader takes besides its arrays: scroll, viewport, the two counts, the handoff's four. */
const FIXED_VECTORS = 8;
/** A loop's vectors in the `Loops` block: its geometry, its space, layer and weight, its palette map. */
const LOOP_VECTORS = 5;
const {
  loops: LOOPS,
  fadeEntries: FADE_ENTRIES,
  sheers: SHEERS,
  labels: LABELS,
  stretches: STRETCHES,
  fadeGate: FADE_GATE,
} = RUNTIME.present;
/** A stretch column's vectors: its bounds, its paper with its scale, its clip. */
const STRETCH_VECTORS = 3;
/** A fade table entry's vectors: its ink map's three columns with their offsets, and its paper. */
const FADE_VECTORS = 4;
/** The entries' factors, four a vector. */
const FADE_PULSE_VECTORS = Math.ceil(FADE_ENTRIES / 4);
/** A loop's layer in the handoff, as the shader reads it: any, the stage, the site layer. */
const LOOP_LAYERS = { any: 0, stage: 1, site: 2 } as const;
/** Uniform vectors a layer takes: its rect, its bounds, its info. */
const LAYER_VECTORS = 3;
/** Uniform vectors a pose takes: body, box, warp, its paper with its flags and opacity, and two palette maps of three. */
const POSE_VECTORS = 10;
/** The vectors of one palette map: its three columns, each with a row of the offset. */
const AFFINE_VECTORS = 3;
/**
 * A pose's opacity rides under its flags: flags + this share of the opacity,
 * short of the next integer, so the flags are the floor and the opacity the rest.
 */
const OPACITY_SHARE = 0.5;
/** A pose's flags: in the viewport's space, clipped to its body, underlaid by before frames. */
const POSE_FLAGS = { viewport: 1, clip: 2, underlay: 4 } as const;
/** A layer's flags: covering, a painted state's variant, a before frame, the handoff's stage. */
const LAYER_FLAGS = { covers: 1, variant: 2, before: 4, stage: 8 } as const;

/** Poses the device's fragment uniforms hold beside the layers, up to the budget. */
export const poseSlots = (maxVectors: number): number =>
  Math.max(
    0,
    Math.min(
      RUNTIME.present.poses,
      Math.floor((maxVectors - FIXED_VECTORS - LAYER_VECTORS * LAYERS) / POSE_VECTORS)
    )
  );

const fragment = (poses: number) => `#version 300 es
precision highp float;
precision highp sampler2DArray;
in vec2 display;
uniform sampler2DArray frames;
uniform vec2 scroll;
uniform vec2 viewport;
uniform int count;
uniform int poseCount;
// Composing into the live print's target (§13.2a): the page's ink flagged in alpha.
uniform bool flagInk;
// The ambient loops, in a block of their own beside the pose budget: their
// count, then each: centre, inner and outer radius; space, layer and weight;
// its palette map's three columns with the offset under them.
layout(std140) uniform Loops {
  ivec4 loopHead;
  vec4 loopData[${LOOPS * LOOP_VECTORS}];
  // The fades' map: model px a cell, cells down a column, across, and down
  // the document (none: no map); where a fade acts, past and whole from, off
  // the paper; each table entry's ink map and paper; each entry's factor
  // this frame, four a vector - its animated fades' values, 1 where none.
  vec4 fadeInfo;
  vec4 fadeGate;
  vec4 fadeTable[${FADE_ENTRIES * FADE_VECTORS}];
  vec4 fadePulse[${FADE_PULSE_VECTORS}];
  // The sheers: each one's box, then its alpha and its ramps' shares of each axis.
  vec4 sheerRect[${SHEERS}];
  vec4 sheerSpec[${SHEERS}];
  // The labelled glyphs (their count is the gate's third): each one's box in
  // the document; its place in the label map and the table entry it labels;
  // each group's phase this frame, below nought the stroke's own opacity.
  vec4 labelBox[${LABELS}];
  vec4 labelAt[${LABELS}];
  vec4 labelPhase[${LABELS}];
  // The stretch columns (their count is the head's second): each one's x-range,
  // foot and band top in the document; its paper, and its scale this frame;
  // where a later cover across it clips it.
  vec4 stretchBand[${STRETCHES}];
  vec4 stretchPaper[${STRETCHES}];
  vec4 stretchClip[${STRETCHES}];
};
uniform highp sampler2D fadeMap;
uniform highp sampler2D labelMap;
// A labelled glyph's factor at a document point in a cell of the entry it labels: its
// nearest stroke's group's phase, or that stroke's own opacity; 1 elsewhere.
float labelled(int entry, vec2 at) {
  int count = int(fadeGate.z + 0.5);
  for (int i = 0; i < ${LABELS}; i++) {
    if (i >= count) break;
    vec4 place = labelAt[i];
    if (int(place.z + 0.5) != entry) continue;
    vec2 inside = at - labelBox[i].xy;
    if (any(lessThan(inside, vec2(0.0))) || any(greaterThanEqual(inside, labelBox[i].zw))) continue;
    vec2 label = texelFetch(labelMap, ivec2(place.xy + floor(inside)), 0).rg;
    int group = int(label.y * 255.0 + 0.5);
    float phase = dot(labelPhase[i], vec4(equal(ivec4(group), ivec4(0, 1, 2, 3))));
    return phase >= 0.0 ? phase : label.x;
  }
  return 1.0;
}
// The share of what lies under a sheer that shows at a document point:
// 1 - alpha h v, each ramp rising from its edge over its share of the axis.
float sheerShare(int i, vec2 at) {
  vec4 box = sheerRect[i];
  vec4 spec = sheerSpec[i];
  vec2 inside = min(at - box.xy, box.xy + box.zw - at);
  vec2 ramp = clamp(inside / max(spec.yz * box.zw, vec2(1e-6)), 0.0, 1.0);
  return 1.0 - spec.x * ramp.x * ramp.y;
}
// The handoff: the stage's lag, the site layer's scale and pivot on screen;
// its shadow's offset, sigma and alpha, and whether it runs; the shadow's
// ink; the stage's bottom in the document and the bare strip above and below it.
uniform vec4 handoffMove;
uniform vec4 handoffShade;
uniform vec4 handoffInk;
uniform vec4 handoffEdge;
uniform vec4 rects[${LAYERS}];
// clip top, clip bottom, the layer's painted share x and y
uniform vec4 bounds[${LAYERS}];
// weight, layer, flags (1 covers, 2 a variant, 4 a before frame), stack
uniform vec4 infos[${LAYERS}];
${
  poses > 0
    ? `uniform vec4 poseBody[${poses}];
uniform vec4 poseBox[${poses}];
// the move: x, y, then cos and sin of the turn over the scale
uniform vec4 poseWarp[${poses}];
// its paper, and its flags (1 the viewport's space, 2 clipped to its body,
// 4 underlaid by before frames) with its opacity in the share below the next
uniform vec4 posePaper[${poses}];
uniform vec4 poseRest[${poses * AFFINE_VECTORS}];
uniform vec4 poseVariant[${poses * AFFINE_VECTORS}];`
    : ''
}
out vec4 colour;

const float DOCUMENT = 0.0;
const float VIEWPORT = 1.0;

bool inside(vec2 p, vec4 box) {
  return p.x >= box.x && p.y >= box.y && p.x < box.z && p.y < box.w;
}

// Where a point is read under the poses of a space: the pose whose moved
// body holds it and the body point it shows; where a moved body left it, the
// surface just past the body's nearest edge, mirrored in; a clipped body
// shows what lies under it where nothing of it has entered yet; else the point.
struct Read { int pose; vec2 at; bool blank; };

${
  poses > 0
    ? `int flagsOf(int i) { return int(floor(posePaper[i].w)); }
float opacityOf(int i) { return fract(posePaper[i].w) / ${OPACITY_SHARE.toFixed(1)}; }
float spaceOf(int i) { return float(flagsOf(i) & ${POSE_FLAGS.viewport}); }`
    : ''
}

// The standard normal's distribution: Abramowitz and Stegun 7.1.26.
float normalCdf(float z) {
  float x = abs(z) / sqrt(2.0);
  float t = 1.0 / (1.0 + 0.3275911 * x);
  float poly = t * (0.254829592 + t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429))));
  float erf = 1.0 - poly * exp(-x * x);
  return z >= 0.0 ? (1.0 + erf) / 2.0 : (1.0 - erf) / 2.0;
}

bool within(vec2 at, vec4 rect, vec4 bound) {
  return at.x >= rect.x && at.x < rect.x + rect.z && at.y >= bound.x && at.y < bound.y;
}

// A layer holds its frame's painting in its top-left share; its alpha flags
// a printed keyframe's ink (§13.2a: 254 on the ink, 255 on the paper).
vec4 texelWithInk(vec2 at, vec4 rect, vec4 bound, float layer) {
  return texture(frames, vec3((at - rect.xy) / rect.zw * bound.zw, layer));
}
vec3 texel(vec2 at, vec4 rect, vec4 bound, float layer) {
  return texelWithInk(at, rect, bound, layer).rgb;
}
float inkOf(float alpha) {
  return clamp((1.0 - alpha) * 255.0, 0.0, 1.0);
}

Read readAt(vec2 p, float space) {
${
  poses > 0
    ? `  for (int i = 0; i < ${poses}; i++) {
    if (i >= poseCount) break;
    if (spaceOf(i) != space) continue;
    vec4 b = poseBody[i];
    vec4 w = poseWarp[i];
    bool clipped = (flagsOf(i) & ${POSE_FLAGS.clip}) == ${POSE_FLAGS.clip};
    if (clipped && !inside(p, b)) continue;
    vec2 c = (b.xy + b.zw) * 0.5;
    vec2 d = p - c - w.xy;
    vec2 local = c + vec2(w.z * d.x + w.w * d.y, -w.w * d.x + w.z * d.y);
    if (inside(local, b)) return Read(i, local, false);
    if (clipped) return Read(i, p, true);
  }
  for (int i = 0; i < ${poses}; i++) {
    if (i >= poseCount) break;
    if (spaceOf(i) != space || !inside(p, poseBody[i])) continue;
    vec4 b = poseBody[i];
    vec4 e = vec4(p.x - b.x, p.y - b.y, b.z - p.x, b.w - p.y);
    float nearest = min(min(e.x, e.y), min(e.z, e.w));
    if (nearest == e.x) return Read(-1, vec2(2.0 * b.x - p.x, p.y), false);
    if (nearest == e.y) return Read(-1, vec2(p.x, 2.0 * b.y - p.y), false);
    if (nearest == e.z) return Read(-1, vec2(2.0 * b.z - p.x, p.y), false);
    return Read(-1, vec2(p.x, 2.0 * b.w - p.y), false);
  }`
    : ''
}
  return Read(-1, p, false);
}

// A layer's pixel in its pose's palette: from the palette the layer was
// painted in to the palette posed, inside the element's box.
vec3 reprinted(vec3 c, Read r, bool variant) {
${
  poses > 0
    ? `  if (r.pose < 0 || !inside(r.at, poseBox[r.pose])) return c;
  int k = r.pose * ${AFFINE_VECTORS};
  vec4 c0 = variant ? poseVariant[k] : poseRest[k];
  vec4 c1 = variant ? poseVariant[k + 1] : poseRest[k + 1];
  vec4 c2 = variant ? poseVariant[k + 2] : poseRest[k + 2];
  return clamp(mat3(c0.xyz, c1.xyz, c2.xyz) * c + vec3(c0.w, c1.w, c2.w), 0.0, 1.0);`
    : '  return c;'
}
}

void main() {
  vec2 onScreen = display * viewport;
  // A device pixel in model px, taken here, where every pixel runs: a
  // derivative is undefined once pixels part ways below.
  float modelPx = fwidth(display.x) * viewport.x;
  vec2 onPage = scroll + onScreen;
  // The handoff: the site layer where its scaled box reaches, else the stage, lowered by its lag.
  bool handing = handoffShade.w > 0.5;
  bool onSite = true;
  vec2 pivot = handoffMove.zw;
  if (handing) {
    vec2 site = pivot + (onScreen - pivot) / handoffMove.y;
    onSite = site.x >= 0.0 && site.x < viewport.x && site.y >= pivot.y;
    if (onSite) onPage = scroll + site;
    else {
      onPage.y -= handoffMove.x;
      // Past the stage's bottom, the gap it leaves lagging above the site
      // layer: the bare strip about the bottom as the stage's frames painted
      // it, folded back into the strip beyond its end.
      float strip = handoffEdge.y + handoffEdge.z;
      if (onPage.y >= handoffEdge.x && strip > 0.0) {
        float start = handoffEdge.x - handoffEdge.y;
        float folded = strip - abs(mod(onPage.y - start, 2.0 * strip) - strip);
        onPage.y = start + min(folded, strip - 0.5);
      }
    }
  }
  Read onViewport = readAt(onScreen, VIEWPORT);
  Read onDocument = readAt(onPage, DOCUMENT);
  // The stretch over the pixel: a column whose band, grown by its scale about
  // its foot, holds the document point reads the document again where the
  // scale moves it from - innermost, where the pixel reads in its pose.
  int stretch = -1;
  vec2 moved = onDocument.at;
  for (int s = 0; s < ${STRETCHES}; s++) {
    if (s >= loopHead.y) break;
    vec4 band = stretchBand[s];
    float scale = stretchPaper[s].w;
    float clip = stretchClip[s].x;
    vec2 p = onDocument.at;
    float from = band.z - (band.z - p.y) / scale;
    if (p.x >= band.x && p.x < band.y && p.y >= band.z - (band.z - band.w) * scale && p.y < clip && from < clip) {
      stretch = s;
      moved = vec2(p.x, from);
      break;
    }
  }
  vec3 movedSum = vec3(0.0);
  float movedTotal = 0.0;
  vec3 sum = vec3(0.0);
  float inkSum = 0.0;
  float total = 0.0;
  // What lies under a row: its section's before frames, read where the row rests.
  vec3 under = vec3(0.0);
  float underTotal = 0.0;
  bool underlaid = ${
    poses > 0
      ? `onDocument.pose >= 0 && (flagsOf(onDocument.pose) & ${POSE_FLAGS.underlay}) == ${POSE_FLAGS.underlay}`
      : 'false'
  };
  // The stack of the covering frames read, once one is.
  float covering = -1.0;
  for (int i = 0; i < ${LAYERS}; i++) {
    if (i >= count) break;
    vec4 info = infos[i];
    int flags = int(info.z + 0.5);
    bool covers = (flags & ${LAYER_FLAGS.covers}) == ${LAYER_FLAGS.covers};
    // Frames come highest stack first: a covering frame is the pixel, crossfaded
    // with the others of its stack; what lies under it is not combined in.
    if (covering >= 0.0 && (!covers || info.w != covering)) break;
    vec4 rect = rects[i];
    vec4 bound = bounds[i];
    // In the handoff a document frame is read only in its own layer's pixels;
    // the stage's last row is read past its clip over the strip below it.
    bool stage = (flags & ${LAYER_FLAGS.stage}) == ${LAYER_FLAGS.stage};
    if (handing && !covers && stage == onSite) continue;
    if (handing && stage && bound.y >= handoffEdge.x - 0.5)
      bound.y = min(rect.y + rect.w, handoffEdge.x + handoffEdge.z);
    if ((flags & ${LAYER_FLAGS.before}) == ${LAYER_FLAGS.before}) {
      if (!underlaid || !within(onPage, rect, bound)) continue;
      under += info.x * texel(onPage, rect, bound, info.y);
      underTotal += info.x;
      continue;
    }
    // WebGL has no ternary over structures.
    Read r = onDocument;
    if (covers) r = onViewport;
    if (!within(r.at, rect, bound)) continue;
    bool variant = (flags & ${LAYER_FLAGS.variant}) == ${LAYER_FLAGS.variant};
    vec4 read = texelWithInk(r.at, rect, bound, info.y);
    sum += info.x * reprinted(read.rgb, r, variant);
    inkSum += info.x * inkOf(read.a);
    total += info.x;
    if (stretch >= 0 && !covers && within(moved, rect, bound)) {
      movedSum += info.x * reprinted(texel(moved, rect, bound, info.y), r, variant);
      movedTotal += info.x;
    }
    if (covers) covering = info.w;
  }
  if (total <= 0.0) {
    colour = vec4(0.0);
    return;
  }
  vec3 shown = sum / total;
  bool inked = inkSum / total > 0.5;
  // The moved read lays its ink over the pixel - past the fades' gate off the
  // column's paper - and leaves the paper's grain as the model painted it.
  if (stretch >= 0 && covering < 0.0 && movedTotal > 0.0) {
    vec3 grown = movedSum / movedTotal;
    vec3 off = abs(grown - stretchPaper[stretch].rgb);
    shown = mix(
      shown,
      grown,
      smoothstep(${(FADE_GATE.from / 255).toFixed(6)}, ${(FADE_GATE.to / 255).toFixed(6)}, max(max(off.r, off.g), off.b))
    );
  }
${
  poses > 0
    ? `  // The pose over the pixel shows over what lies under it, by its opacity;
  // where its moved body left the pixel, what lies under it shows.
  Read r = onDocument;
  if (covering >= 0.0) r = onViewport;
  if (r.pose >= 0) {
    vec3 paper = posePaper[r.pose].rgb;
    vec3 beneath = underTotal > 0.0 ? mix(paper, under / underTotal, min(1.0, underTotal)) : paper;
    if (r.blank) {
      shown = beneath;
      inked = false;
    }
    else if (inside(r.at, poseBox[r.pose])) shown = mix(beneath, shown, opacityOf(r.pose));
  }`
    : ''
}
  // The ambient loops: each wash adds its palette map of the pixel as it
  // stood before any loop, less that pixel, weighted inside its disc or
  // ring - read where the pixel reads, in its space and, while the handoff
  // runs, in its layer - so washes and fades compose as CSS composites them.
  // The pixel as it stands before any loop: the fades and the washes read it.
  vec3 base = shown;
  // The fades: a veil's share given back and a soft or faint ink given its
  // colour, off the map where the document pixel reads, only where it stands
  // off its paper past the paper's grain.
  if (fadeInfo.w > 0.0 && covering < 0.0) {
    vec2 cellAt = floor(onDocument.at / fadeInfo.x);
    if (cellAt.x >= 0.0 && cellAt.y >= 0.0 && cellAt.x < fadeInfo.z && cellAt.y < fadeInfo.w) {
      float column = floor(cellAt.y / fadeInfo.y);
      vec2 cell = texelFetch(
        fadeMap,
        ivec2(int(column * fadeInfo.z + cellAt.x), int(cellAt.y - column * fadeInfo.y)),
        0
      ).rg;
      int green = int(cell.y * 255.0 + 0.5);
      int entry = green & ${FADE_ENTRY_LIMIT - 1};
      int sheer = green >> ${FADE_ENTRY_BITS};
      if (cell.x < 1.0 || green > 0) {
        int k = entry * ${FADE_VECTORS};
        vec4 c0 = fadeTable[k];
        vec4 c1 = fadeTable[k + 1];
        vec4 c2 = fadeTable[k + 2];
        vec3 p = fadeTable[k + 3].rgb;
        vec3 inked = clamp(mat3(c0.xyz, c1.xyz, c2.xyz) * base + vec3(c0.w, c1.w, c2.w), 0.0, 1.0);
        vec3 off = abs(base - p);
        float gate = smoothstep(fadeGate.x, fadeGate.y, max(max(off.r, off.g), off.b));
        float pulse = dot(fadePulse[entry / 4], vec4(equal(ivec4(entry % 4), ivec4(0, 1, 2, 3))));
        float share = sheer > 0 ? sheerShare(sheer - 1, onDocument.at) : 1.0;
        float label = labelled(entry, onDocument.at);
        shown = mix(base, p + (inked - p) * cell.x * pulse * share * label, gate);
      }
    }
  }
  int loopCount = loopHead.x;
  if (loopCount > 0) {
    vec3 washed = vec3(0.0);
    Read loopRead = onDocument;
    if (covering >= 0.0) loopRead = onViewport;
    float loopSpace = covering >= 0.0 ? VIEWPORT : DOCUMENT;
    float loopLayer = onSite ? ${LOOP_LAYERS.site.toFixed(1)} : ${LOOP_LAYERS.stage.toFixed(1)};
    for (int i = 0; i < ${LOOPS}; i++) {
      if (i >= loopCount) break;
      vec4 g = loopData[i * ${LOOP_VECTORS}];
      vec4 f = loopData[i * ${LOOP_VECTORS} + 1];
      if (f.x != loopSpace) continue;
      if (handing && f.y > 0.0 && f.y != loopLayer) continue;
      float d = distance(loopRead.at, g.xy);
      float aa = max(modelPx, 1e-3);
      float within = clamp((g.w - d) / aa + 0.5, 0.0, 1.0);
      if (g.z > 0.0) within *= clamp((d - g.z) / aa + 0.5, 0.0, 1.0);
      float k = f.z * within;
      if (f.w > 0.0) k *= sheerShare(int(f.w + 0.5) - 1, loopRead.at);
      if (k <= 0.0) continue;
      vec4 c0 = loopData[i * ${LOOP_VECTORS} + 2];
      vec4 c1 = loopData[i * ${LOOP_VECTORS} + 3];
      vec4 c2 = loopData[i * ${LOOP_VECTORS} + 4];
      vec3 mapped = clamp(mat3(c0.xyz, c1.xyz, c2.xyz) * base + vec3(c0.w, c1.w, c2.w), 0.0, 1.0);
      washed += k * (mapped - base);
    }
    shown = clamp(shown + washed, 0.0, 1.0);
  }
  // The site layer's box shadow over the stage: its box moved by the offset,
  // blurred by the Gaussian, in the ink at the shadow's alpha.
  if (handing && !onSite && covering < 0.0) {
    float sigma = max(handoffShade.y, 1e-3);
    float left = pivot.x - pivot.x * handoffMove.y;
    float right = left + viewport.x * handoffMove.y;
    float vertical = normalCdf((onScreen.y - (pivot.y + handoffShade.x)) / sigma);
    float across = normalCdf((onScreen.x - left) / sigma) - normalCdf((onScreen.x - right) / sigma);
    shown = mix(shown, handoffInk.rgb, handoffShade.z * vertical * across);
  }
  colour = vec4(shown, flagInk && inked ? ${COMPOSITE_ALPHA.ink.toFixed(1)} : ${COMPOSITE_ALPHA.paper.toFixed(1)});
}`;

function compile(gl: WebGL2RenderingContext, kind: number, source: string): WebGLShader {
  const shader = gl.createShader(kind);
  if (!shader) throw new Error('shader');
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    throw new Error(gl.getShaderInfoLog(shader) ?? 'shader');
  }
  return shader;
}

const DEGREES = Math.PI / 180;
/** An eight-bit channel's top: a code value over this is the texture's [0, 1]. */
const CODE_VALUES = 255;

/** The handoff's uniforms, packed as the shader reads them: off where none runs. */
export function handoffUniforms(handoff: ShownHandoff | null) {
  if (!handoff) {
    return {
      move: new Float32Array([0, 1, 0, 0]),
      shade: new Float32Array([0, 1, 0, 0]),
      ink: new Float32Array(4),
      edge: new Float32Array(4),
    };
  }
  const { lag, scale, pivot, shadow } = handoff.pose;
  const [r, g, b] = handoff.shade;
  return {
    move: new Float32Array([lag, scale, pivot.x, pivot.y]),
    shade: new Float32Array([shadow.offset, shadow.sigma, shadow.alpha, 1]),
    ink: new Float32Array([r / CODE_VALUES, g / CODE_VALUES, b / CODE_VALUES, 1]),
    edge: new Float32Array([handoff.siteTop, handoff.bare.above, handoff.bare.below, 0]),
  };
}

/** The pose layer's uniforms for up to `slots` poses, packed as the shader reads them. */
export function poseUniforms(poses: readonly ShownPose[], slots: number) {
  const shown = poses.slice(0, slots);
  const body = new Float32Array(Math.max(1, slots) * 4);
  const box = new Float32Array(Math.max(1, slots) * 4);
  const warp = new Float32Array(Math.max(1, slots) * 4);
  const paper = new Float32Array(Math.max(1, slots) * 4);
  const rest = new Float32Array(Math.max(1, slots) * AFFINE_VECTORS * 4);
  const variant = new Float32Array(Math.max(1, slots) * AFFINE_VECTORS * 4);
  const corners = (r: Rect) => [r.x, r.y, r.x + r.width, r.y + r.height];
  // Each column of the map with a row of its offset.
  const columns = (map: Affine) =>
    [0, 1, 2].flatMap((c) => [
      map.m[c * 3] ?? 0,
      map.m[c * 3 + 1] ?? 0,
      map.m[c * 3 + 2] ?? 0,
      map.b[c] ?? 0,
    ]);
  shown.forEach((pose, i) => {
    const { x, y, rotate } = pose.move;
    // A scale of zero has no inverse: the smallest positive one shows nothing either.
    const scale = Math.max(pose.move.scale, Number.EPSILON);
    body.set(corners(pose.body), i * 4);
    box.set(corners(pose.box), i * 4);
    warp.set([x, y, Math.cos(rotate * DEGREES) / scale, Math.sin(rotate * DEGREES) / scale], i * 4);
    paper.set(
      [
        pose.paper[0] / CODE_VALUES,
        pose.paper[1] / CODE_VALUES,
        pose.paper[2] / CODE_VALUES,
        (pose.space === 'viewport' ? POSE_FLAGS.viewport : 0) +
          (pose.clip ? POSE_FLAGS.clip : 0) +
          (pose.underlay ? POSE_FLAGS.underlay : 0) +
          OPACITY_SHARE * Math.min(1, Math.max(0, pose.opacity)),
      ],
      i * 4
    );
    rest.set(columns(pose.rest), i * AFFINE_VECTORS * 4);
    variant.set(columns(pose.variant), i * AFFINE_VECTORS * 4);
  });
  return { count: shown.length, body, box, warp, paper, rest, variant };
}

/** The `Loops` block's head: one vector, its count first. */
const LOOP_HEAD = 4;

/** The `Loops` block's size, bytes: its head and every entry. */
const LOOP_BYTES = (LOOP_HEAD + LOOPS * LOOP_VECTORS * 4) * 4;
/** The fades' factors' place in the block, bytes: after the loops, the fades' info, gate and table. */
const FADE_PULSE_AT = LOOP_BYTES + (2 + FADE_ENTRIES * FADE_VECTORS) * 4 * 4;
/** The sheers' place in the block, bytes: after the factors. */
const FADE_SHEER_AT = FADE_PULSE_AT + FADE_PULSE_VECTORS * 4 * 4;
/** The labels' place in the block, bytes: after the sheers; their phases after their boxes and places. */
const FADE_LABEL_AT = FADE_SHEER_AT + SHEERS * 2 * 4 * 4;
const FADE_LABEL_PHASE_AT = FADE_LABEL_AT + LABELS * 2 * 4 * 4;
/** The fades' part of the block, after the loops: its info, its gate, its table, its factors, its sheers, its labels. */
const FADE_BYTES = FADE_LABEL_PHASE_AT - LOOP_BYTES + LABELS * 4 * 4;
/** The stretches' place in the block, bytes: after the fades, each column's bounds, then each one's paper and scale. */
const STRETCH_AT = LOOP_BYTES + FADE_BYTES;
const STRETCH_BYTES = STRETCHES * STRETCH_VECTORS * 4 * 4;

/**
 * The stretch columns as the block holds them, written into `into`: each
 * one's bounds, then each one's paper and scale, then each one's clip, up
 * to the block's size.
 */
export function stretchData(
  stretches: readonly ShownStretch[],
  into: Float32Array = new Float32Array(STRETCH_BYTES / 4)
): Float32Array {
  into.fill(0);
  stretches.slice(0, STRETCHES).forEach(({ x0, x1, foot, top, clip, paper, scale }, i) => {
    into.set([x0, x1, foot, top], i * 4);
    into.set(
      [paper[0] / CODE_VALUES, paper[1] / CODE_VALUES, paper[2] / CODE_VALUES, scale],
      (STRETCHES + i) * 4
    );
    into.set([clip, 0, 0, 0], (2 * STRETCHES + i) * 4);
  });
  return into;
}

/**
 * The labelled glyphs' phases as the block holds them, written into `into`:
 * each glyph's groups up to the labels' size, and below nought - each
 * stroke's own opacity - past them.
 */
export function labelPhaseData(
  phases: readonly (readonly number[])[],
  into: Float32Array = new Float32Array(LABELS * 4)
): Float32Array {
  into.fill(-1);
  phases.slice(0, LABELS).forEach((groups, i) => {
    into.set(groups.slice(0, LABEL_GROUPS), i * 4);
  });
  return into;
}

/**
 * The entries' factors as the block holds them, written into `into`: each
 * entry's up to the table's size, 1 past them.
 */
export function fadePulseData(
  factors: readonly number[],
  into: Float32Array = new Float32Array(FADE_PULSE_VECTORS * 4)
): Float32Array {
  into.fill(1);
  into.set(factors.slice(0, FADE_ENTRIES));
  return into;
}

/** The fades' part of the block, as it holds them: the map's info and the gate, then each entry up to its size, each at a factor of 1. */
export function fadeBlock(
  fades: ShownFades | null,
  layout: { readonly rows: number; readonly across: number; readonly total: number } | null,
  labels: LabelLayout | null = null
): Float32Array {
  const block = new Float32Array(FADE_BYTES / 4);
  block.set(fadePulseData([]), (FADE_PULSE_AT - LOOP_BYTES) / 4);
  block.set(labelPhaseData([]), (FADE_LABEL_PHASE_AT - LOOP_BYTES) / 4);
  if (!fades || !layout) return block;
  const labelled = labels ? fades.labels.slice(0, LABELS) : [];
  block.set([fades.cell, layout.rows, layout.across, layout.total], 0);
  block.set([fades.gate.from / CODE_VALUES, fades.gate.to / CODE_VALUES, labelled.length, 0], 4);
  fades.entries.slice(0, FADE_ENTRIES).forEach(({ map, paper }, i) => {
    const at = 8 + i * FADE_VECTORS * 4;
    [0, 1, 2].forEach((c) => {
      block.set(
        [map.m[c * 3] ?? 0, map.m[c * 3 + 1] ?? 0, map.m[c * 3 + 2] ?? 0, map.b[c] ?? 0],
        at + c * 4
      );
    });
    block.set([paper[0] / CODE_VALUES, paper[1] / CODE_VALUES, paper[2] / CODE_VALUES, 1], at + 12);
  });
  const sheersAt = (FADE_SHEER_AT - LOOP_BYTES) / 4;
  fades.sheers.slice(0, SHEERS).forEach(({ rect, alpha, feather }, i) => {
    block.set([rect.x, rect.y, rect.width, rect.height], sheersAt + i * 4);
    block.set([alpha, feather.x, feather.y, 0], sheersAt + (SHEERS + i) * 4);
  });
  const labelsAt = (FADE_LABEL_AT - LOOP_BYTES) / 4;
  labelled.forEach(({ entry, glyph }, i) => {
    const place = labels?.origins[i] ?? { x: 0, y: 0 };
    const { x, y, width, height } = glyph.box;
    block.set([x, y, width, height], labelsAt + i * 4);
    block.set([place.x, place.y, entry, 0], labelsAt + (LABELS + i) * 4);
  });
  return block;
}

/**
 * The loops as the `Loops` block holds them, up to its size, written into
 * `data` (the presenter's own, held across frames): the count and the
 * stretches' count, then each loop. The floats in use follow the count.
 */
export function loopData(
  loops: readonly ShownLoop[],
  data: ArrayBuffer = new ArrayBuffer(LOOP_BYTES),
  stretches = 0
): { count: number; data: ArrayBuffer; floats: number } {
  const shown = loops.slice(0, LOOPS);
  new Int32Array(data, 0, LOOP_HEAD).set([shown.length, Math.min(stretches, STRETCHES), 0, 0]);
  const body = new Float32Array(data, LOOP_HEAD * 4);
  shown.forEach((loop, i) => {
    const at = i * LOOP_VECTORS * 4;
    body.set([loop.centre.x, loop.centre.y, loop.inner, loop.outer], at);
    body.set(
      [
        loop.space === 'viewport' ? 1 : 0,
        LOOP_LAYERS[loop.layer],
        Math.min(1, Math.max(0, loop.weight)),
        loop.space === 'document' ? loop.sheer : 0,
      ],
      at + 4
    );
    const { m, b } = loop.map;
    [0, 1, 2].forEach((c) => {
      body.set([m[c * 3] ?? 0, m[c * 3 + 1] ?? 0, m[c * 3 + 2] ?? 0, b[c] ?? 0], at + 8 + c * 4);
    });
  });
  return { count: shown.length, data, floats: LOOP_HEAD + shown.length * LOOP_VECTORS * 4 };
}

export function createPresenter(canvas: HTMLCanvasElement): Presenter {
  const gl = canvas.getContext('webgl2', {
    alpha: true,
    antialias: false,
    premultipliedAlpha: true,
  });
  if (!gl) throw new Error('WebGL2 is unavailable');
  const slots = poseSlots(gl.getParameter(gl.MAX_FRAGMENT_UNIFORM_VECTORS) as number);
  const program = gl.createProgram();
  gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, VERTEX));
  gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, fragment(slots)));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw new Error(gl.getProgramInfoLog(program) ?? 'program');
  }
  gl.useProgram(program);
  const vertices = gl.createVertexArray();
  gl.bindVertexArray(vertices);
  const at = (name: string) => gl.getUniformLocation(program, name);
  const u = {
    frames: at('frames'),
    flagInk: at('flagInk'),
    scroll: at('scroll'),
    viewport: at('viewport'),
    count: at('count'),
    poseCount: at('poseCount'),
    rects: at('rects'),
    bounds: at('bounds'),
    infos: at('infos'),
    poseBody: at('poseBody'),
    poseBox: at('poseBox'),
    poseWarp: at('poseWarp'),
    posePaper: at('posePaper'),
    poseRest: at('poseRest'),
    poseVariant: at('poseVariant'),
    handoffMove: at('handoffMove'),
    handoffShade: at('handoffShade'),
    handoffInk: at('handoffInk'),
    handoffEdge: at('handoffEdge'),
  };
  gl.uniform1i(u.frames, 0);
  gl.uniform1i(at('fadeMap'), 1);
  gl.uniform1i(at('labelMap'), 2);
  // The fades' map on the second unit, the labels' on the third: none until the page's fades are drawn.
  const fadeMap = createFadeMap(gl);
  const labelMap = createLabelMap(gl);
  const maxSide = gl.getParameter(gl.MAX_TEXTURE_SIZE) as number;
  const restore = () => {
    gl.useProgram(program);
    gl.bindVertexArray(vertices);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, fadeMap.texture);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, labelMap.texture);
    gl.activeTexture(gl.TEXTURE0);
  };
  // The live print's passes build on the same context (§13.2a); the presenter's state is restored after.
  const riso = createRiso(gl, canvas);
  restore();
  // The loops' block: bound once, written each frame.
  const loopBuffer = gl.createBuffer();
  gl.bindBuffer(gl.UNIFORM_BUFFER, loopBuffer);
  gl.bufferData(gl.UNIFORM_BUFFER, LOOP_BYTES + FADE_BYTES + STRETCH_BYTES, gl.DYNAMIC_DRAW);
  const loopBytes = new ArrayBuffer(LOOP_BYTES);
  const loopFloats = new Float32Array(loopBytes);
  const pulseFloats = new Float32Array(FADE_PULSE_VECTORS * 4);
  const phaseFloats = new Float32Array(LABELS * 4);
  const stretchFloats = new Float32Array(STRETCH_BYTES / 4);
  gl.uniformBlockBinding(program, gl.getUniformBlockIndex(program, 'Loops'), 0);
  gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, loopBuffer);

  let array: WebGLTexture | null = null;
  let size = { width: 0, height: 0 };
  let layerCount = 0;
  /** Each layer's painted share of its size, x and y. */
  const painted = new Float32Array(LAYERS * 2);
  const free: number[] = [];

  const rects = new Float32Array(LAYERS * 4);
  const bounds = new Float32Array(LAYERS * 4);
  const infos = new Float32Array(LAYERS * 4);

  return {
    poses: slots,
    allocate(width, height, budgetBytes) {
      if (array) gl.deleteTexture(array);
      array = gl.createTexture();
      size = { width, height };
      layerCount = Math.max(
        1,
        Math.min(LAYERS, Math.floor(budgetBytes / (width * height * BYTES_PER_PIXEL)))
      );
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, array);
      gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.RGBA8, width, height, layerCount);
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      free.length = 0;
      for (let layer = layerCount - 1; layer >= 0; layer -= 1) free.push(layer);
    },
    capacity: () => layerCount,
    upload(bitmap) {
      const layer = free.pop();
      if (layer === undefined || !array) return null;
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, array);
      const width = Math.min(bitmap.width, size.width);
      const height = Math.min(bitmap.height, size.height);
      gl.texSubImage3D(
        gl.TEXTURE_2D_ARRAY,
        0,
        0,
        0,
        layer,
        width,
        height,
        1,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        bitmap
      );
      painted.set([width / size.width, height / size.height], layer * 2);
      return { layer };
    },
    release(held) {
      if (!free.includes(held.layer)) free.push(held.layer);
    },
    resize(width, height) {
      canvas.width = width;
      canvas.height = height;
      gl.viewport(0, 0, width, height);
    },
    fades(fades) {
      const layout = fades ? fadeLayout(fades.width, fades.height, fades.cell, maxSide) : null;
      if (fades && layout) fadeMap.draw(fades.cells, layout);
      const glyphs = (fades?.labels ?? []).slice(0, LABELS).map(({ glyph }) => glyph);
      const labelled = glyphs.length > 0 ? labelLayout(glyphs, maxSide) : null;
      if (labelled) labelMap.draw(glyphs, labelled);
      restore();
      gl.bindBuffer(gl.UNIFORM_BUFFER, loopBuffer);
      gl.bufferSubData(gl.UNIFORM_BUFFER, LOOP_BYTES, fadeBlock(fades, layout, labelled));
    },
    texture: (slot, source) => {
      riso.texture(slot, source);
      restore();
    },
    sample: (width) => {
      const sampled = riso.sample(width);
      restore();
      return sampled;
    },
    draw(scene) {
      const { print } = scene;
      if (print) riso.begin();
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      if (!array || scene.frames.length === 0) {
        if (print) {
          gl.bindFramebuffer(gl.FRAMEBUFFER, null);
          gl.clear(gl.COLOR_BUFFER_BIT);
        }
        return;
      }
      gl.uniform1i(u.flagInk, print ? 1 : 0);
      const shown = drawOrder(scene.frames).slice(0, LAYERS);
      shown.forEach(({ held, rect, clip, weight, covers, variant, before, stage, stack }, i) => {
        rects.set([rect.x, rect.y, rect.width, rect.height], i * 4);
        bounds.set(
          [clip.top, clip.bottom, painted[held.layer * 2] ?? 1, painted[held.layer * 2 + 1] ?? 1],
          i * 4
        );
        const flags =
          (covers ? LAYER_FLAGS.covers : 0) +
          (variant ? LAYER_FLAGS.variant : 0) +
          (before ? LAYER_FLAGS.before : 0) +
          (stage ? LAYER_FLAGS.stage : 0);
        infos.set([weight, held.layer, flags, stack], i * 4);
      });
      gl.uniform2f(u.scroll, scene.scroll.x, scene.scroll.y);
      gl.uniform2f(u.viewport, scene.viewport.width, scene.viewport.height);
      gl.uniform1i(u.count, shown.length);
      gl.uniform4fv(u.rects, rects);
      gl.uniform4fv(u.bounds, bounds);
      gl.uniform4fv(u.infos, infos);
      const handoff = handoffUniforms(scene.handoff);
      gl.uniform4fv(u.handoffMove, handoff.move);
      gl.uniform4fv(u.handoffShade, handoff.shade);
      gl.uniform4fv(u.handoffInk, handoff.ink);
      gl.uniform4fv(u.handoffEdge, handoff.edge);
      const poses = poseUniforms(scene.poses, slots);
      gl.uniform1i(u.poseCount, poses.count);
      if (slots > 0) {
        gl.uniform4fv(u.poseBody, poses.body);
        gl.uniform4fv(u.poseBox, poses.box);
        gl.uniform4fv(u.poseWarp, poses.warp);
        gl.uniform4fv(u.posePaper, poses.paper);
        gl.uniform4fv(u.poseRest, poses.rest);
        gl.uniform4fv(u.poseVariant, poses.variant);
      }
      // The block's count is written every frame: none drawn is a count of none.
      gl.bindBuffer(gl.UNIFORM_BUFFER, loopBuffer);
      const { floats } = loopData(scene.loops, loopBytes, scene.stretches.length);
      gl.bufferSubData(gl.UNIFORM_BUFFER, 0, loopFloats, 0, floats);
      gl.bufferSubData(gl.UNIFORM_BUFFER, STRETCH_AT, stretchData(scene.stretches, stretchFloats));
      gl.bufferSubData(
        gl.UNIFORM_BUFFER,
        FADE_PULSE_AT,
        fadePulseData(scene.fadePulse, pulseFloats)
      );
      gl.bufferSubData(
        gl.UNIFORM_BUFFER,
        FADE_LABEL_PHASE_AT,
        labelPhaseData(scene.labelPhase, phaseFloats)
      );
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, array);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (print) {
        riso.finish(print, scene.scroll, {
          x: 0,
          y: 0,
          width: scene.viewport.width,
          height: scene.viewport.height,
        });
        restore();
      }
    },
  };
}
