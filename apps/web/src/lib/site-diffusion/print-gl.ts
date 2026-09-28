/**
 * The local print on the GPU (docs/SITE_DIFFUSION.md §3a, phase A): the live
 * capture printed through the palette at display rate, in WebGL2. Pass for
 * pass it is `separateCpu` (`print-cpu.ts`), which is checked against the
 * service's own separation:
 *
 *   ink       the ink map's boxes → drum index (R) and photograph mask (G),
 *             drawn in paint order, nearest - the service's `_rasterise`
 *   model     phase B: the model's texture warped to the page as it stands
 *             now (`model-warp.ts`), enlarged by the print contract's
 *             resampling (`print-upscale.ts`), its lightness crossfaded
 *             between revisions → RG32F (lightness, present)
 *   classify  lightness (CIELAB L by the service's table), the midpoint
 *             rule, line and tone coverage → RGBA32F planes
 *   dom       the DOM's marks (phase D), as the blend's → R8; grown along
 *             rows by a cell, past each line's end → R8 (phase H)
 *   core      the page's ink (line above the screen's first level) grown by
 *             the guard along rows, then columns, OR the marks → R8
 *   dots      per centre of the screen's dot lattice: whether any pixel it
 *             can print (a rank below the reach) lies in the core → R8
 *   print     the knockout (the core, and each pixel's dot if cut), the
 *             screen (strict >, anchored to the document origin), coverage →
 *             paper + amount × drum
 *
 * A blend style (phase C) is the page with the model's material over it,
 * pass for pass `blendCpu` / `blendLayersCpu` (`print-blend.ts`):
 *
 *   dom       the DOM's own marks (phase D): text lines and controls, cleared
 *             by the opaque surfaces over them, boxes in paint order → R8
 *   marks     the page's own marks (integer luma, WCAG's non-text contrast),
 *             OR the DOM's → R8
 *   spread    the core: marks grown by half a model pixel, a row pass and a
 *             column pass → R8
 *   unmapped  per texture layer, where it maps nothing → RG8; grown by the
 *             feather along rows and columns, OR the core: what each layer's
 *             feather keeps (RG), and what lies near where it maps nothing
 *             (BA) → RGBA8; counted along rows → RGBA32F
 *   ground    the DOM's grounds (phase G): boxes that paint under their
 *             content, in paint order, each its index → R8 (0 the root)
 *   compose   the feather (the counts down the column), each texture layer
 *             warped and enlarged, the style's CIELAB reading, encoded by
 *             table - from the page as kept: its ink byte for byte and each
 *             ground in its case's print (phases F and G), each pixel's share
 *             of its ground's move by table and scaled by the material
 *             present, its bytes moved on the fixed-point grid in integers.
 *             The core prints the page as kept.
 *
 * Every intermediate is kept in frame pixels, row 0 = the frame's top; only
 * the last pass flips rows for the canvas. Nothing is read back to the CPU.
 */

import type { GroundBox, InkMapHeader, Rect } from './ink-map';
import { groundInstances, inkInstances, markInstances } from './ink-raster';
import { isBlank, MAX_PIECES, pxScaleOf, rangeOf, type ModelWarp } from './model-warp';
import {
  BUCKET_BITS,
  casePrintsOf,
  COARSE,
  CONTRAST_PARTNERS,
  EDGES,
  GROUND_NONE,
  groundMoveOf,
  KEEP_BITS,
  KEEP_STEPS,
  LIN,
  lumaOf,
  MAX_GROUNDS,
  mixStepsOf,
  reachOf,
  type BlendTerms,
  type GroundMove,
  type Rgb,
} from './print-blend';
import { offInkTone, screenReach, type PrintInks } from './print-cpu';
import {
  ENCODE_EDGES,
  L_SCALE,
  LUMINANCE_ROW,
  RGB_TO_XYZ,
  SRGB_LINEAR,
  TO_WHITE,
  ROOT_STEPS,
  rootSeedOf,
  WHITE,
  XYZ_TO_RGB,
} from './print-lab';
import { SITE_DIFFUSION } from './params';

/** Black ink plus the service's most spot inks. */
const MAX_INKS = 1 + SITE_DIFFUSION.printMaxSpots;
const MAX_ANCHORS = SITE_DIFFUSION.printMaxAnchors;
/** A texture layer: the newest model revision, and the one it fades in over. */
const LAYERS = 2;
/** Where a pixel's material comes from (`LayerCase`): current alone, previous alone, both. */
const CASES = 3;
/** A case's rows of moves: one per ground index the plane holds (the root and its grounds). */
const GROUND_ROWS = MAX_GROUNDS + 1;
/** A move's map row: each channel's 256 bytes side by side. */
const MAP_WIDTH = 3 * 256;
/** The bucket table as a texture, rows of 256 (`COARSE` has 2^(GRID_BITS - BUCKET_BITS) + 1). */
const COARSE_WIDTH = 256;
const COARSE_ROWS = Math.ceil(COARSE.length / COARSE_WIDTH);

const HEADER = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
precision highp isampler2D;
`;

/** One triangle over the whole target. */
const FULL_VERTEX = `${HEADER}
void main() {
  vec2 corner = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0);
}`;

/** One ink-map box per instance, in frame pixels. */
const BOX_VERTEX = `${HEADER}
layout(location = 0) in vec4 aBox;
layout(location = 1) in float aValue;
uniform vec2 uSize;
flat out float vValue;
void main() {
  int v = gl_VertexID;
  vec2 corner = vec2(v == 1 || v == 2 || v == 4 ? 1.0 : 0.0, v == 2 || v == 4 || v == 5 ? 1.0 : 0.0);
  vec2 position = aBox.xy + corner * aBox.zw;
  gl_Position = vec4(position / uSize * 2.0 - 1.0, 0.0, 1.0);
  vValue = aValue;
}`;

/** Regions write R (drum / 255), photographs G (1) - the colour mask picks. */
const BOX_FRAGMENT = `${HEADER}
flat in float vValue;
out vec4 color;
void main() {
  color = vec4(vValue / 255.0, vValue, 0.0, 0.0);
}`;

/**
 * The contract's roots (print-lab.ts `inverseRoot`): Newton steps from a bit
 * seed, in sums and products alone - never pow, sqrt or a division, whose
 * results differ between GPUs.
 */
const ROOTS = `
const float THIRD = ${(1 / 3).toPrecision(9)};
const float TINY = ${(2 ** -126).toPrecision(9)};
float inverseSquareRoot(float x) {
  float y = intBitsToFloat(${rootSeedOf(2)} - floatBitsToInt(x) / 2);
  for (int k = 0; k < ${ROOT_STEPS[2]}; k += 1) y = y * ((3.0 - x * (y * y)) * 0.5);
  return y;
}
float cubeRoot(float x) {
  float y = intBitsToFloat(${rootSeedOf(3)} - floatBitsToInt(x) / 3);
  for (int k = 0; k < ${ROOT_STEPS[3]}; k += 1) y = y * ((4.0 - x * (y * y * y)) * THIRD);
  return x * y * y;
}
float lengthOf(float square) {
  return square >= TINY ? square * inverseSquareRoot(square) : 0.0;
}`;

const LIGHTNESS = `
uniform sampler2D uLinear;
uniform vec3 uLuminance;
${ROOTS}
const float EPSILON = ${((6 / 29) ** 3).toPrecision(9)};
const float TO_SLOPE = ${(1 / (3 * (6 / 29) ** 2)).toPrecision(9)};
const float OFFSET = ${(4 / 29).toPrecision(9)};
const float L_SCALE = ${L_SCALE.toPrecision(9)};
float linearOfByte(float byte) {
  return texelFetch(uLinear, ivec2(int(byte), 0), 0).r;
}
/** L of an 8-bit sRGB pixel, channels as 0-255. */
float lightnessOfBytes(vec3 bytes) {
  float y = linearOfByte(bytes.r) * uLuminance.x + linearOfByte(bytes.g) * uLuminance.y
    + linearOfByte(bytes.b) * uLuminance.z;
  float f = y > EPSILON ? cubeRoot(y) : y * TO_SLOPE + OFFSET;
  return (116.0 * f - 16.0) * L_SCALE;
}
float lightnessOf(vec3 rgb) {
  return lightnessOfBytes(round(rgb * 255.0));
}`;

/**
 * Each texture layer warped from where its frame stood to where the page is
 * now, and enlarged by the print contract's bilinear (float32, edges held,
 * rounded half to even): the model's bytes at a print pixel, or nothing (w =
 * 0) where the layer maps nothing. Presence is decided on integer pixel
 * ranges (`rangeOf`): the last piece a pixel is in decides it - a blank piece
 * (scale 0) maps nothing - and outside every piece the base does, except in
 * a hole. The layers' coverage fades toward the page where one of them is
 * absent: `cover` weighs each by the crossfade.
 */
const MODEL_WARP = `
const int MAX_ANCHORS = ${MAX_ANCHORS};
const int MAX_PIECES = ${MAX_PIECES};
uniform sampler2D uModel0;
uniform sampler2D uModel1;
uniform int uOn[${LAYERS}];
uniform ivec2 uModelSize[${LAYERS}];
uniform vec4 uBase[${LAYERS}];
uniform vec4 uBaseMap[${LAYERS}];
uniform ivec4 uBaseRange[${LAYERS}];
uniform int uHoleCount[${LAYERS}];
uniform ivec4 uHoles[${LAYERS * MAX_ANCHORS}];
uniform int uPieceCount[${LAYERS}];
uniform ivec4 uPieceRange[${LAYERS * MAX_PIECES}];
uniform vec4 uPieceTarget[${LAYERS * MAX_PIECES}];
uniform vec4 uPieceMap[${LAYERS * MAX_PIECES}];
uniform vec2 uVisible;
uniform vec2 uPxScale;
uniform float uMix;
bool within(ivec2 p, ivec4 r) {
  return p.x >= r.x && p.y >= r.y && p.x < r.z && p.y < r.w;
}
vec3 texel(sampler2D s, ivec2 at) {
  return round(texelFetch(s, at, 0).rgb * 255.0);
}
vec3 sampledBytes(sampler2D s, ivec2 size, vec2 position) {
  position = clamp(position, vec2(0.0), vec2(size - 1));
  vec2 corner = floor(position);
  ivec2 a = ivec2(corner);
  ivec2 b = min(a + 1, size - 1);
  vec2 f = position - corner;
  vec2 g = 1.0 - f;
  vec3 top = texel(s, a) * g.x + texel(s, ivec2(b.x, a.y)) * f.x;
  vec3 bottom = texel(s, ivec2(a.x, b.y)) * g.x + texel(s, b) * f.x;
  return clamp(roundEven(top * g.y + bottom * f.y), 0.0, 255.0);
}
const int NOTHING = -2;
const int BASE = -1;
/** The region layer i samples pixel p through: BASE, a piece, or NOTHING. */
int regionOf(int i, ivec2 p) {
  if (uOn[i] == 0) return NOTHING;
  int found = NOTHING;
  for (int k = 0; k < MAX_PIECES; k += 1) {
    if (k >= uPieceCount[i]) break;
    if (within(p, uPieceRange[i * MAX_PIECES + k])) found = k;
  }
  if (found != NOTHING) return uPieceMap[i * MAX_PIECES + found].z > 0.0 ? found : NOTHING;
  if (!within(p, uBaseRange[i])) return NOTHING;
  for (int k = 0; k < MAX_ANCHORS; k += 1) {
    if (k >= uHoleCount[i]) break;
    if (within(p, uHoles[i * MAX_ANCHORS + k])) return NOTHING;
  }
  return BASE;
}
vec2 viewportOf(ivec2 p) {
  return uVisible + (vec2(p) + 0.5) * uPxScale;
}
vec4 layerBytes(int i, sampler2D s, ivec2 p) {
  int region = regionOf(i, p);
  if (region == NOTHING) return vec4(0.0);
  vec4 target = region == BASE ? uBase[i] : uPieceTarget[i * MAX_PIECES + region];
  vec4 map = region == BASE ? uBaseMap[i] : uPieceMap[i * MAX_PIECES + region];
  vec2 scaled = (viewportOf(p) - target.xy) * map.zw;
  vec2 position = (map.xy + scaled) - 0.5;
  return vec4(sampledBytes(s, uModelSize[i], position), 1.0);
}
/** The crossfade's weight of each layer at a pixel: 0 where it maps nothing. */
vec2 cover(vec4 current, vec4 previous) {
  return vec2(current.w > 0.5 ? uMix : 0.0, previous.w > 0.5 ? 1.0 - uMix : 0.0);
}`;

/**
 * The model's lightness at each print pixel, crossfaded between the layers →
 * RG32F (lightness, coverage). Coverage 0: the page's own lightness prints.
 */
const MODEL_FRAGMENT = `${HEADER}
${LIGHTNESS}
${MODEL_WARP}
out vec4 model;
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  vec4 current = layerBytes(0, uModel0, p);
  vec4 previous = layerBytes(1, uModel1, p);
  vec2 w = cover(current, previous);
  float coverage = w.x + w.y;
  if (coverage <= 0.0) {
    model = vec4(0.0);
    return;
  }
  // One layer: its own lightness. Two: their crossfade, whose weights sum to one.
  float light = w.y == 0.0 ? lightnessOfBytes(current.rgb)
    : w.x == 0.0 ? lightnessOfBytes(previous.rgb)
    : w.x * lightnessOfBytes(current.rgb) + w.y * lightnessOfBytes(previous.rgb);
  model = vec4(light, coverage, 0.0, 0.0);
}`;

const CLASSIFY_FRAGMENT = `${HEADER}
${LIGHTNESS}
uniform sampler2D uFrame;
uniform sampler2D uInk;
uniform sampler2D uModel;
uniform bool uHasModel;
uniform vec2 uSize;
uniform float uPaperLight;
uniform float uKeep;
uniform float uRest;
uniform float uInkLight[${MAX_INKS}];
out vec4 planes;
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  vec2 uv = (vec2(p) + 0.5) / uSize;
  float light = lightnessOf(texture(uFrame, uv).rgb);
  vec2 ink = texelFetch(uInk, p, 0).rg;
  int drum = int(round(ink.r * 255.0));
  if (drum > 0 && light < (uInkLight[drum] + uInkLight[0]) / 2.0) drum = 0;
  float span = max(uPaperLight - uInkLight[drum], 1.0);
  vec2 model = uHasModel ? texelFetch(uModel, p, 0).rg : vec2(0.0);
  // Full coverage prints the service's mix exactly; partial fades toward the page.
  float mixed = uKeep * light + uRest * model.x;
  float shown = model.y >= 1.0 ? mixed : light + model.y * (mixed - light);
  float tone = clamp((uPaperLight - shown) / span, 0.0, 1.0);
  float line = clamp((uPaperLight - light) / span, 0.0, 1.0);
  planes = vec4(line, tone, float(drum), ink.g > 0.5 ? 1.0 : 0.0);
}`;

/**
 * The screen's dot a tile pixel belongs to (`screen.screen_dots`): the nearest
 * centre of the lattice {(i·cell, j·cell) : i + j even}, the upper one on a
 * diamond's edge. Tile coordinates are non-negative, so division is exact.
 */
const SCREEN_DOT = `
ivec2 dotOf(ivec2 t, int cell) {
  ivec2 corner = t / cell;
  ivec2 f = t - corner * cell;
  bool even = ((corner.x + corner.y) & 1) == 0;
  bool first = even ? f.x + f.y <= cell : f.y <= f.x;
  return ivec2(even == first ? corner.x : corner.x + 1, first ? corner.y : corner.y + 1);
}`;

/**
 * Per centre of the screen's dot lattice (one texel per (i, j); only i + j
 * even is a centre): whether any pixel of its dot that can print - a rank
 * below the reach - lies in the core. The dot is its diamond |dx| + |dy| <=
 * cell, less the edge pixels a neighbour owns; pixels outside the frame are
 * not the page's and cut nothing.
 */
const DOTS_FRAGMENT = `${HEADER}
${SCREEN_DOT}
uniform sampler2D uCore;
uniform sampler2D uTile;
uniform ivec2 uFrameSize;
uniform ivec2 uAnchor;
uniform int uCell;
uniform int uReach;
out vec4 cut;
void main() {
  ivec2 centre = ivec2(gl_FragCoord.xy);
  float found = 0.0;
  int period = 2 * uCell;
  float ranks = float(period * period);
  if (((centre.x + centre.y) & 1) == 0) {
    for (int dy = -uCell; dy <= uCell; dy += 1) {
      int across = uCell - abs(dy);
      for (int dx = -across; dx <= across; dx += 1) {
        ivec2 t = centre * uCell + ivec2(dx, dy);
        ivec2 p = t - uAnchor;
        if (any(lessThan(p, ivec2(0))) || any(greaterThanEqual(p, uFrameSize))) continue;
        if (dotOf(t, uCell) != centre) continue;
        // The tile holds (rank + 1/2) / N: its rank is the whole part of N times it.
        int rank = int(floor(texelFetch(uTile, t % period, 0).r * ranks));
        if (rank < uReach && texelFetch(uCore, p, 0).r > 0.5) found = 1.0;
      }
    }
  }
  cut = vec4(found);
}`;

const PRINT_FRAGMENT = `${HEADER}
${SCREEN_DOT}
uniform sampler2D uPlanes;
uniform sampler2D uCore;
uniform sampler2D uDots;
uniform sampler2D uTile;
uniform ivec2 uFrameSize;
uniform ivec2 uAnchor;
uniform int uCell;
uniform vec3 uPaper;
uniform vec3 uInk[${MAX_INKS}];
out vec4 color;
void main() {
  ivec2 q = ivec2(gl_FragCoord.xy);
  ivec2 p = ivec2(q.x, uFrameSize.y - 1 - q.y);
  vec4 planes = texelFetch(uPlanes, p, 0);
  float line = planes.r;
  float tone = planes.g;
  int drum = int(planes.b + 0.5);
  bool photo = planes.a > 0.5;
  float value = photo ? max(tone, line) : tone;
  float screened = value;
  bool clear = true;
  if (uCell >= 1) {
    ivec2 t = p + uAnchor;
    clear = texelFetch(uCore, p, 0).r < 0.5 && texelFetch(uDots, dotOf(t, uCell), 0).r < 0.5;
    screened = value > texelFetch(uTile, t % (2 * uCell), 0).r ? 1.0 : 0.0;
  }
  screened = photo || clear ? screened : 0.0;
  float amount = photo ? screened : (drum > 0 ? line : max(line, screened));
  color = vec4((uPaper + amount * (uInk[drum] - uPaper)) / 255.0, 1.0);
}`;

/** The page frame's bytes at a print pixel, edges held: as the classify pass reads them. */
const FRAME_BYTES = `
uniform sampler2D uFrame;
uniform ivec2 uFrameSize;
vec3 frameBytes(ivec2 p) {
  p = clamp(p, ivec2(0), uFrameSize - 1);
  return round(texture(uFrame, (vec2(p) + 0.5) / vec2(uFrameSize)).rgb * 255.0);
}
int lumaOf(vec3 bytes) {
  ivec3 b = ivec3(bytes);
  return (b.r * 19595 + b.g * 38470 + b.b * 7471 + 32768) >> 16;
}`;

/**
 * The page's own marks (the service's `contract.marks`): the 3 × 3
 * neighbourhood spans a mark's contrast, or the pixel contrasts with the
 * paper that way - or the DOM names it (phase D). Integers and a table: exact.
 */
const MARKS_FRAGMENT = `${HEADER}
${FRAME_BYTES}
uniform sampler2D uPartners;
uniform sampler2D uDom;
uniform int uPaperLuma;
out vec4 found;
int partnerOf(int luma) {
  return int(texelFetch(uPartners, ivec2(luma, 0), 0).r);
}
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  int low = 255;
  int high = 0;
  for (int dy = -1; dy <= 1; dy += 1) {
    for (int dx = -1; dx <= 1; dx += 1) {
      int luma = lumaOf(frameBytes(p + ivec2(dx, dy)));
      low = min(low, luma);
      high = max(high, luma);
    }
  }
  bool mark = high >= partnerOf(low);
  if (uPaperLuma >= 0) {
    int own = lumaOf(frameBytes(p));
    mark = mark || max(own, uPaperLuma) >= partnerOf(min(own, uPaperLuma));
  }
  found = vec4(mark || texelFetch(uDom, p, 0).r > 0.5 ? 1.0 : 0.0);
}`;

/**
 * One axis of a box over binary planes (RGBA; nothing outside the frame):
 * whether any pixel within the radius is set - above `uLevel` - or how many
 * are. A grown plane with `uAlso` (the core) writes two: RG set wherever the
 * core is too, BA as grown alone.
 */
const SPREAD_FRAGMENT = `${HEADER}
uniform sampler2D uSource;
uniform sampler2D uAlso;
uniform bool uHasAlso;
uniform ivec2 uFrameSize;
uniform ivec2 uStep;
uniform int uRadius;
uniform float uLevel;
uniform bool uCount;
out vec4 spread;
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  vec4 total = vec4(0.0);
  for (int k = -uRadius; k <= uRadius; k += 1) {
    ivec2 s = p + uStep * k;
    if (all(greaterThanEqual(s, ivec2(0))) && all(lessThan(s, uFrameSize))) {
      total += vec4(greaterThan(texelFetch(uSource, s, 0), vec4(uLevel)));
    }
  }
  if (!uCount) total = min(total, vec4(1.0));
  if (uHasAlso) {
    float also = texelFetch(uAlso, p, 0).r > 0.5 ? 1.0 : 0.0;
    total = vec4(max(total.rg, vec2(also)), total.rg);
  }
  spread = total;
}`;

/** Per texture layer, 1 where it maps nothing (R: current, G: previous). */
const UNMAPPED_FRAGMENT = `${HEADER}
${MODEL_WARP}
out vec4 unmapped;
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  unmapped = vec4(regionOf(0, p) == NOTHING ? 1.0 : 0.0, regionOf(1, p) == NOTHING ? 1.0 : 0.0, 0.0, 0.0);
}`;

/** CIELAB as the service's `restyle.lab_of` / `rgb_of`, and the encode table. */
const LAB = `
uniform sampler2D uLinear;
uniform sampler2D uEncode;
uniform vec3 uToXyz[3];
uniform vec3 uToRgb[3];
uniform vec3 uWhite;
uniform vec3 uToWhite;
${ROOTS}
const float EPSILON = ${((6 / 29) ** 3).toPrecision(9)};
const float SLOPE = ${(3 * (6 / 29) ** 2).toPrecision(9)};
const float TO_SLOPE = ${(1 / (3 * (6 / 29) ** 2)).toPrecision(9)};
const float OFFSET = ${(4 / 29).toPrecision(9)};
const float BREAK = ${(6 / 29).toPrecision(9)};
const float L_SCALE = ${L_SCALE.toPrecision(9)};
const float TO_L = ${(1 / L_SCALE).toPrecision(9)};
const float TO_F = ${(1 / 116).toPrecision(9)};
const float TO_A = ${(1 / 500).toPrecision(9)};
const float TO_B = ${(1 / 200).toPrecision(9)};
float rowOf(vec3 c, vec3 m) {
  return (c.x * m.x + c.y * m.y) + c.z * m.z;
}
float labF(float t) {
  return t > EPSILON ? cubeRoot(t) : t * TO_SLOPE + OFFSET;
}
float labFInverse(float f) {
  return f > BREAK ? (f * f) * f : (f - OFFSET) * SLOPE;
}
vec3 labOfBytes(vec3 bytes) {
  vec3 linear = vec3(
    texelFetch(uLinear, ivec2(int(bytes.r), 0), 0).r,
    texelFetch(uLinear, ivec2(int(bytes.g), 0), 0).r,
    texelFetch(uLinear, ivec2(int(bytes.b), 0), 0).r
  );
  float fx = labF(rowOf(linear, uToXyz[0]) * uToWhite.x);
  float fy = labF(rowOf(linear, uToXyz[1]) * uToWhite.y);
  float fz = labF(rowOf(linear, uToXyz[2]) * uToWhite.z);
  return vec3((116.0 * fy - 16.0) * L_SCALE, 500.0 * (fx - fy), 200.0 * (fy - fz));
}
float encodeLinear(float value) {
  int low = 0;
  int high = ${ENCODE_EDGES.length};
  for (int k = 0; k < 9; k += 1) {
    if (low >= high) break;
    int middle = (low + high) >> 1;
    if (texelFetch(uEncode, ivec2(middle, 0), 0).r < value) low = middle + 1;
    else high = middle;
  }
  return float(low);
}
vec3 bytesOfLab(vec3 lab) {
  float fy = (lab.x * TO_L + 16.0) * TO_F;
  float fx = fy + lab.y * TO_A;
  float fz = fy - lab.z * TO_B;
  vec3 xyz = vec3(labFInverse(fx) * uWhite.x, labFInverse(fy) * uWhite.y, labFInverse(fz) * uWhite.z);
  return vec3(
    encodeLinear(clamp(rowOf(xyz, uToRgb[0]), 0.0, 1.0)),
    encodeLinear(clamp(rowOf(xyz, uToRgb[1]), 0.0, 1.0)),
    encodeLinear(clamp(rowOf(xyz, uToRgb[2]), 0.0, 1.0))
  );
}`;

/**
 * A ground's move in integers (phase G, `print-blend.ts` `movedByte`): each
 * channel byte's linear light on the fixed-point grid, moved by its share
 * toward the ground's map row, and encoded by counting the edges below it in
 * two lookups - highp int arithmetic, which every GPU does alike.
 */
const GROUND_MOVE = `
uniform isampler2D uShares;
uniform isampler2D uMaps;
uniform isampler2D uLin;
uniform isampler2D uEdges;
uniform isampler2D uCoarse;
int encodeGrid(int value) {
  int bucket = value >> ${BUCKET_BITS};
  int below = texelFetch(uCoarse, ivec2(bucket % ${COARSE_WIDTH}, bucket / ${COARSE_WIDTH}), 0).r;
  if (below >= ${EDGES.length}) return below;
  return texelFetch(uEdges, ivec2(below, 0), 0).r < value ? below + 1 : below;
}
int movedByte(int byte, int channel, int share, int row) {
  int lin = texelFetch(uLin, ivec2(byte, 0), 0).r;
  int target = texelFetch(uMaps, ivec2(channel * 256 + byte, row), 0).r;
  return encodeGrid((lin * (${KEEP_STEPS} - share) + target * share + ${KEEP_STEPS / 2}) >> ${KEEP_BITS});
}`;

/**
 * The blend print onto the canvas: the core as the page kept, its ink byte
 * for byte; elsewhere the page as kept moved toward the style's reading of
 * the model by each layer's crossfade weight times what its feather leaves
 * (`print-blend.ts`). The page as kept is its ground's move in integers - the
 * share by luma and presence, the bytes on the grid - so no arithmetic of the
 * GPU's can move it.
 */
const COMPOSE_FRAGMENT = `${HEADER}
${FRAME_BYTES}
${LAB}
${MODEL_WARP}
${GROUND_MOVE}
uniform sampler2D uCore;
uniform sampler2D uCounts;
uniform sampler2D uGround;
uniform bool uHasGrounds;
uniform bool uHasModel;
uniform int uFeather;
uniform float uArea;
uniform vec3 uKeep;
uniform vec3 uRest;
uniform float uHeadroom;
uniform int uWindow;
uniform int uMixSteps;
out vec4 color;
vec2 bounded(vec2 ab, vec2 page) {
  float square = ab.x * ab.x + ab.y * ab.y;
  float limit = lengthOf(page.x * page.x + page.y * page.y) + uHeadroom;
  return lengthOf(square) > limit ? ab * (limit * inverseSquareRoot(square)) : ab;
}
void main() {
  ivec2 q = ivec2(gl_FragCoord.xy);
  ivec2 p = ivec2(q.x, uFrameSize.y - 1 - q.y);
  vec3 page = frameBytes(p);
  color = vec4(page / 255.0, 1.0);
  if (!uHasModel) return;
  vec4 current = layerBytes(0, uModel0, p);
  vec4 previous = layerBytes(1, uModel1, p);
  vec2 w = cover(current, previous);
  float coverage = w.x + w.y;
  if (coverage <= 0.0) return;
  // Kept (RG) and near where a layer maps nothing (BA), across the feather's window.
  vec4 count = vec4(0.0);
  for (int k = -uFeather; k <= uFeather; k += 1) {
    int y = p.y + k;
    if (y >= 0 && y < uFrameSize.y) count += texelFetch(uCounts, ivec2(p.x, y), 0);
  }
  // The page as kept: the share by luma, scaled by the material present, then the bytes.
  int layerCase = w.y == 0.0 ? 0 : w.x == 0.0 ? 1 : 2;
  ivec2 present = (${KEEP_STEPS} * (uWindow - ivec2(count.ba)) + (uWindow >> 1)) / uWindow;
  int presence = layerCase == 0 ? present.x : layerCase == 1 ? present.y
    : (uMixSteps * present.x + (${KEEP_STEPS} - uMixSteps) * present.y + ${KEEP_STEPS / 2}) >> ${KEEP_BITS};
  // Each pixel's ground (phase G): its case's row of shares and moves; none keeps its bytes.
  int ground = uHasGrounds ? int(round(texelFetch(uGround, p, 0).r * 255.0)) : ${GROUND_NONE};
  vec3 kept = page;
  if (ground != ${GROUND_NONE}) {
    ivec3 bytes = ivec3(page);
    int row = layerCase * ${GROUND_ROWS} + ground;
    int share = texelFetch(uShares, ivec2(lumaOf(page), row), 0).r;
    share = (share * presence + ${KEEP_STEPS / 2}) >> ${KEEP_BITS};
    kept = vec3(
      movedByte(bytes.r, 0, share, row),
      movedByte(bytes.g, 1, share, row),
      movedByte(bytes.b, 2, share, row)
    );
  }
  if (texelFetch(uCore, p, 0).r > 0.5) {
    color = vec4(kept / 255.0, 1.0);
    return;
  }
  // One layer: its own reading. Two: their crossfade, whose weights sum to one - no division.
  vec3 model = w.y == 0.0 ? labOfBytes(current.rgb)
    : w.x == 0.0 ? labOfBytes(previous.rgb)
    : w.x * labOfBytes(current.rgb) + w.y * labOfBytes(previous.rgb);
  // Each layer: its crossfade weight times what its own feather leaves.
  float amount = w.x * (1.0 - count.x * uArea) + w.y * (1.0 - count.y * uArea);
  vec3 own = labOfBytes(page);
  vec3 start = labOfBytes(kept);
  vec3 styled = uRest * model + uKeep * own;
  styled.yz = bounded(styled.yz, own.yz);
  color = vec4(bytesOfLab(start + amount * (styled - start)) / 255.0, 1.0);
}`;

/** A separated print's needs besides the frame: the inks and the screen. */
export interface SeparateSetup {
  readonly kind: 'separate';
  readonly inks: PrintInks;
  /** `tileOf` the published ranks; null for an unscreened print. */
  readonly tile: Float32Array | null;
  readonly cell: number;
  /** The style's share of the page's lightness: with the inks, what the screen can reach off ink. */
  readonly keepLuma: number;
  readonly paperLight: number;
  readonly inkLight: readonly number[];
}

/** A blend print's needs besides the frame: the style's shares, and the paper. */
export interface BlendSetup {
  readonly kind: 'blend';
  readonly terms: BlendTerms;
  /** The palette's paper; null when none is known (edges alone mark the page). */
  readonly paper: Rgb | null;
}

export type PrintSetup = SeparateSetup | BlendSetup;

/** A model texture on one of the printer's two slots, and where it goes now. */
export interface ModelLayer {
  readonly slot: 0 | 1;
  readonly warp: ModelWarp;
  /** The material's tone over each of the frame's grounds (phase G); absent: none measured. */
  readonly materials?: ReadonlyMap<number, Rgb> | null;
}

/** Phase B: the model's share of one print. */
export interface ModelPrint {
  /** The print frame on the page now, viewport px - the print canvas covers it. */
  readonly visible: Rect;
  readonly current: ModelLayer | null;
  /** The revision `current` fades in over; null once the fade is done. */
  readonly previous: ModelLayer | null;
  /** 0 = previous only, 1 = current only. */
  readonly mix: number;
  /** Share of the page's own lightness where the model is present (a separated print). */
  readonly keepLuma: number;
  /** Each of the frame's grounds' page tone (phase G); absent: the page is kept as it is. */
  readonly grounds?: ReadonlyMap<number, Rgb> | null;
}

export interface Size {
  readonly width: number;
  readonly height: number;
}

interface Target {
  readonly texture: WebGLTexture;
  readonly framebuffer: WebGLFramebuffer;
  readonly size: Size;
}

type ProgramName =
  | 'box'
  | 'model'
  | 'classify'
  | 'dots'
  | 'print'
  | 'marks'
  | 'spread'
  | 'unmapped'
  | 'compose';

interface Program {
  readonly program: WebGLProgram;
  readonly uniforms: ReadonlyMap<string, WebGLUniformLocation | null>;
}

/** A uniform's location; null (a no-op for `gl.uniform*`) when the compiler dropped it. */
const at = (program: Program, name: string): WebGLUniformLocation | null =>
  program.uniforms.get(name) ?? null;

function compile(gl: WebGL2RenderingContext, vertex: string, fragment: string): Program | null {
  const shader = (type: number, source: string) => {
    const created = gl.createShader(type);
    if (!created) return null;
    gl.shaderSource(created, source);
    gl.compileShader(created);
    return gl.getShaderParameter(created, gl.COMPILE_STATUS) ? created : null;
  };
  const vs = shader(gl.VERTEX_SHADER, vertex);
  const fs = shader(gl.FRAGMENT_SHADER, fragment);
  const program = gl.createProgram();
  if (!vs || !fs || !program) return null;
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  const uniforms = new Map<string, WebGLUniformLocation | null>();
  const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS) as number;
  for (let index = 0; index < count; index += 1) {
    const info = gl.getActiveUniform(program, index);
    if (!info) continue;
    const name = info.name.replace(/\[0\]$/, '');
    uniforms.set(name, gl.getUniformLocation(program, info.name));
  }
  return { program, uniforms };
}

/**
 * The printer: one WebGL2 context on the print canvas. `create` answers null
 * when the device cannot print locally (no WebGL2, no float render targets,
 * a shader that will not build) - the caller keeps the service path.
 */
export class GlPrinter {
  private readonly gl: WebGL2RenderingContext;
  private readonly programs: Record<ProgramName, Program>;
  private readonly linear: WebGLTexture;
  private readonly frameTexture: WebGLTexture;
  private readonly models: readonly [WebGLTexture, WebGLTexture];
  private readonly modelSizes: [Size, Size] = [
    { width: 0, height: 0 },
    { width: 0, height: 0 },
  ];
  private model: Target | null = null;
  private frameSize: Size = { width: 0, height: 0 };
  private tile: WebGLTexture | null = null;
  private ink: Target | null = null;
  private planes: Target | null = null;
  /* The separation's knockout (phase H): the lattice's cut dots, and how far ink guards. */
  private dots: Target | null = null;
  private reach = 0;
  private marksWhole = false;
  /* The blend print's planes (phase C). */
  private readonly partners: WebGLTexture;
  private readonly encodeEdges: WebGLTexture;
  private dom: Target | null = null;
  private marks: Target | null = null;
  private spread: Target | null = null;
  private core: Target | null = null;
  private unmapped: Target | null = null;
  private grown: Target | null = null;
  private keep: Target | null = null;
  private rowCounts: Target | null = null;
  /* Each ground's move (phases F and G): the plane, the grid's tables, each case's rows. */
  private ground: Target | null = null;
  private readonly lin: WebGLTexture;
  private readonly edges: WebGLTexture;
  private readonly coarse: WebGLTexture;
  private readonly shares: WebGLTexture;
  private readonly maps: WebGLTexture;
  /** Moves by ground tone and print, this frame's and the one before's. */
  private moves = new Map<string, GroundMove>();
  /** The move each case's ground row holds now, by key: an unchanged one is not built again. */
  private shownRows: (string | undefined)[] = [];
  /** The rows as uploaded: each case's block, uploaded whole when any of its rows changes. */
  private readonly shareRows = new Int32Array(256 * CASES * GROUND_ROWS);
  private readonly mapRows = new Int32Array(MAP_WIDTH * CASES * GROUND_ROWS);
  private readonly boxes: {
    regions: WebGLBuffer;
    images: WebGLBuffer;
    marks: WebGLBuffer;
    grounds: WebGLBuffer;
    vao: WebGLVertexArrayObject;
  };
  private counts = { regions: 0, images: 0, marks: 0, grounds: 0 };
  /** The ground indices the plane holds: the root, and every box's below 255. */
  private groundRows = 1;
  private setup: PrintSetup | null = null;
  private lost = false;
  private readonly onLost = () => {
    this.lost = true;
  };

  static create(canvas: HTMLCanvasElement): GlPrinter | null {
    const gl = canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      premultipliedAlpha: false,
      preserveDrawingBuffer: false,
      powerPreference: 'high-performance',
    });
    if (!gl || !gl.getExtension('EXT_color_buffer_float')) return null;
    const box = compile(gl, BOX_VERTEX, BOX_FRAGMENT);
    const model = compile(gl, FULL_VERTEX, MODEL_FRAGMENT);
    const classify = compile(gl, FULL_VERTEX, CLASSIFY_FRAGMENT);
    const dots = compile(gl, FULL_VERTEX, DOTS_FRAGMENT);
    const print = compile(gl, FULL_VERTEX, PRINT_FRAGMENT);
    const marks = compile(gl, FULL_VERTEX, MARKS_FRAGMENT);
    const spread = compile(gl, FULL_VERTEX, SPREAD_FRAGMENT);
    const unmapped = compile(gl, FULL_VERTEX, UNMAPPED_FRAGMENT);
    const compose = compile(gl, FULL_VERTEX, COMPOSE_FRAGMENT);
    const programs = {
      box,
      model,
      classify,
      dots,
      print,
      marks,
      spread,
      unmapped,
      compose,
    };
    if (Object.values(programs).some((program) => program === null)) return null;
    return new GlPrinter(gl, programs as Record<ProgramName, Program>);
  }

  private constructor(gl: WebGL2RenderingContext, programs: Record<ProgramName, Program>) {
    this.gl = gl;
    this.programs = programs;
    gl.canvas.addEventListener('webglcontextlost', this.onLost);
    this.linear = this.dataTexture(gl.R32F, gl.RED, gl.FLOAT, 256, 1, SRGB_LINEAR);
    const partners = Float32Array.from(CONTRAST_PARTNERS);
    this.partners = this.dataTexture(gl.R32F, gl.RED, gl.FLOAT, partners.length, 1, partners);
    this.encodeEdges = this.dataTexture(
      gl.R32F,
      gl.RED,
      gl.FLOAT,
      ENCODE_EDGES.length,
      1,
      ENCODE_EDGES
    );
    this.lin = this.intTexture(256, 1, LIN);
    this.edges = this.intTexture(EDGES.length, 1, EDGES);
    const coarse = new Int32Array(COARSE_WIDTH * COARSE_ROWS);
    coarse.set(COARSE);
    this.coarse = this.intTexture(COARSE_WIDTH, COARSE_ROWS, coarse);
    this.shares = this.intTexture(256, CASES * GROUND_ROWS, null);
    this.maps = this.intTexture(MAP_WIDTH, CASES * GROUND_ROWS, null);
    this.frameTexture = this.texture(gl.LINEAR);
    // Model textures are read texel by texel: the contract resamples, not the sampler.
    this.models = [this.texture(gl.NEAREST), this.texture(gl.NEAREST)];
    const regions = gl.createBuffer();
    const images = gl.createBuffer();
    const marks = gl.createBuffer();
    const grounds = gl.createBuffer();
    const vao = gl.createVertexArray();
    if (!regions || !images || !marks || !grounds || !vao) {
      throw new Error('WebGL buffers unavailable');
    }
    this.boxes = { regions, images, marks, grounds, vao };
  }

  /** The context is gone: nothing more will print. */
  get failed(): boolean {
    return this.lost || this.gl.isContextLost();
  }

  configure(setup: PrintSetup): void {
    const { gl } = this;
    const previous = this.setup;
    const cellOf = (s: PrintSetup | null) => (s?.kind === 'separate' ? s.cell : null);
    if (setup.kind !== previous?.kind || cellOf(setup) !== cellOf(previous)) {
      // The planes are the kind's, the dot lattice sized by the cell: rebuilt with the next frame.
      this.dropTargets();
    }
    this.setup = setup;
    if (this.tile) gl.deleteTexture(this.tile);
    this.tile = null;
    this.reach = 0;
    if (setup.kind === 'separate' && setup.tile && setup.cell >= 1) {
      const period = 2 * setup.cell;
      this.tile = this.dataTexture(gl.R32F, gl.RED, gl.FLOAT, period, period, setup.tile);
      // The style's keep, not a print's: the knockout never moves with the model.
      const top = offInkTone(setup.keepLuma, setup.paperLight, setup.inkLight[0], setup.cell);
      this.reach = screenReach(setup.cell, top);
    }
  }

  /**
   * Uploads a new capture frame (the canvas prints at `size`, the frame the
   * service would have been sent). Texture storage is reused while the
   * source keeps its size.
   */
  upload(source: TexImageSource, sourceSize: Size, size: Size): void {
    const { gl } = this;
    gl.bindTexture(gl.TEXTURE_2D, this.frameTexture);
    if (sourceSize.width !== this.frameSize.width || sourceSize.height !== this.frameSize.height) {
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA8,
        sourceSize.width,
        sourceSize.height,
        0,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        null
      );
      this.frameSize = sourceSize;
    }
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, source);
    this.resize(size);
  }

  /**
   * A model texture onto `slot`: the service's PNG, bytes as they are - no
   * colour conversion, no premultiplication - since the print contract
   * resamples exactly these.
   */
  uploadModel(slot: 0 | 1, source: TexImageSource, size: Size): void {
    const { gl } = this;
    gl.bindTexture(gl.TEXTURE_2D, this.models[slot]);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA8,
      size.width,
      size.height,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      source
    );
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.BROWSER_DEFAULT_WEBGL);
    this.modelSizes[slot] = size;
  }

  /**
   * The ink map for the frame now on the texture: boxes in frame px, paint
   * order - a separation's drums and photographs, the DOM's marks.
   */
  inkMap(header: Pick<InkMapHeader, 'regions' | 'images' | 'marks' | 'marksClipped'>): void {
    const { gl } = this;
    const { regions, images } = inkInstances(header);
    const marks = header.marks ?? [];
    this.marksWhole = marks.length > 0 && header.marksClipped !== true;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.boxes.regions);
    gl.bufferData(gl.ARRAY_BUFFER, regions, gl.DYNAMIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.boxes.images);
    gl.bufferData(gl.ARRAY_BUFFER, images, gl.DYNAMIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.boxes.marks);
    gl.bufferData(gl.ARRAY_BUFFER, markInstances(marks), gl.DYNAMIC_DRAW);
    this.counts = {
      ...this.counts,
      regions: header.regions.length,
      images: header.images.length,
      marks: marks.length,
    };
  }

  /** The grounds of the frame now on the texture (phase G): boxes in frame px, paint order. */
  grounds(boxes: readonly GroundBox[]): void {
    const { gl } = this;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.boxes.grounds);
    gl.bufferData(gl.ARRAY_BUFFER, groundInstances(boxes), gl.DYNAMIC_DRAW);
    this.counts = { ...this.counts, grounds: boxes.length };
    const indices = boxes.map(([index]) => index).filter((index) => index !== GROUND_NONE);
    this.groundRows = Math.min(GROUND_ROWS, Math.max(0, ...indices) + 1);
  }

  /**
   * Prints the uploaded frame; `origin` is its top-left in document px of the
   * frame. With `model`, the model's lightness takes its share where present.
   */
  print(origin: readonly [number, number], model: ModelPrint | null = null): boolean {
    if (this.setup?.kind === 'blend') return this.printBlend(this.setup, model);
    const { gl, setup, ink, planes, dom, marks, spread, core, dots } = this;
    if (this.failed || setup?.kind !== 'separate' || !ink || !planes || !this.model) return false;
    if (!dom || !marks || !spread || !core || !dots) return false;
    const size = planes.size;

    // ink: boxes → drum (R) and photograph (G)
    gl.bindFramebuffer(gl.FRAMEBUFFER, ink.framebuffer);
    gl.viewport(0, 0, size.width, size.height);
    gl.colorMask(true, true, true, true);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.colorMask(true, false, false, false);
    this.drawBoxes(this.boxes.regions, this.counts.regions, size);
    gl.colorMask(false, true, false, false);
    this.drawBoxes(this.boxes.images, this.counts.images, size);
    gl.colorMask(true, true, true, true);

    const hasModel = model !== null && (model.current !== null || model.previous !== null);
    if (model && hasModel) this.drawModel(model, size);

    // classify: lightness, drums, coverage
    const classify = this.programs.classify;
    gl.bindFramebuffer(gl.FRAMEBUFFER, planes.framebuffer);
    gl.useProgram(classify.program);
    this.bind(0, this.frameTexture, at(classify, 'uFrame'));
    this.bind(1, this.linear, at(classify, 'uLinear'));
    this.bind(2, ink.texture, at(classify, 'uInk'));
    this.bind(3, this.model.texture, at(classify, 'uModel'));
    gl.uniform1i(at(classify, 'uHasModel'), hasModel ? 1 : 0);
    gl.uniform2f(at(classify, 'uSize'), size.width, size.height);
    gl.uniform3f(at(classify, 'uLuminance'), ...LUMINANCE_ROW);
    gl.uniform1f(at(classify, 'uPaperLight'), setup.paperLight);
    const keep = model?.keepLuma ?? 1;
    gl.uniform1f(at(classify, 'uKeep'), keep);
    gl.uniform1f(at(classify, 'uRest'), 1 - keep);
    gl.uniform1fv(at(classify, 'uInkLight'), padded(setup.inkLight, MAX_INKS));
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    const cell = this.tile ? setup.cell : 0;
    const period = 2 * cell;
    const anchor = cell >= 1 ? [origin[0] % period, origin[1] % period] : [0, 0];

    if (cell >= 1) {
      // dom: the DOM's marks, in paint order - a mark sets, an occluder clears
      gl.bindFramebuffer(gl.FRAMEBUFFER, dom.framebuffer);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      this.drawBoxes(this.boxes.marks, this.counts.marks, size);

      // core: the marks grown along rows by a cell - past a line's end, where
      // its punctuation sits - OR the page's ink grown by the guard (a pixel
      // where the marks vouch for the text, a cell where not), rows then columns
      const box = this.programs.spread;
      gl.useProgram(box.program);
      gl.uniform2i(at(box, 'uFrameSize'), size.width, size.height);
      gl.uniform1i(at(box, 'uCount'), 0);
      const pass = (
        from: Target,
        to: Target,
        step: [number, number],
        radius: number,
        level: number,
        also: Target | null = null
      ) => {
        gl.bindFramebuffer(gl.FRAMEBUFFER, to.framebuffer);
        this.bind(0, from.texture, at(box, 'uSource'));
        this.bind(1, (also ?? from).texture, at(box, 'uAlso'));
        gl.uniform1i(at(box, 'uHasAlso'), also ? 1 : 0);
        gl.uniform2i(at(box, 'uStep'), ...step);
        gl.uniform1i(at(box, 'uRadius'), radius);
        gl.uniform1f(at(box, 'uLevel'), level);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      };
      const guard = this.marksWhole ? 1 : cell;
      pass(dom, marks, [1, 0], cell, 0.5);
      pass(planes, spread, [1, 0], guard, 0.5 / period ** 2);
      pass(spread, core, [0, 1], guard, 0.5, marks);

      // dots: each centre of the lattice, cut when a pixel it can print is in the core
      const program = this.programs.dots;
      gl.bindFramebuffer(gl.FRAMEBUFFER, dots.framebuffer);
      gl.viewport(0, 0, dots.size.width, dots.size.height);
      gl.useProgram(program.program);
      this.bind(0, core.texture, at(program, 'uCore'));
      this.bind(1, this.tile ?? this.linear, at(program, 'uTile'));
      gl.uniform2i(at(program, 'uFrameSize'), size.width, size.height);
      gl.uniform2i(at(program, 'uAnchor'), anchor[0], anchor[1]);
      gl.uniform1i(at(program, 'uCell'), cell);
      gl.uniform1i(at(program, 'uReach'), this.reach);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    // print: knockout, screen, inks - onto the canvas
    const program = this.programs.print;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, size.width, size.height);
    gl.useProgram(program.program);
    this.bind(0, planes.texture, at(program, 'uPlanes'));
    this.bind(1, core.texture, at(program, 'uCore'));
    this.bind(2, dots.texture, at(program, 'uDots'));
    this.bind(3, this.tile ?? this.linear, at(program, 'uTile'));
    gl.uniform2i(at(program, 'uFrameSize'), size.width, size.height);
    gl.uniform2i(at(program, 'uAnchor'), anchor[0], anchor[1]);
    gl.uniform1i(at(program, 'uCell'), cell);
    gl.uniform3f(at(program, 'uPaper'), ...setup.inks.paper);
    gl.uniform3fv(
      at(program, 'uInk'),
      padded([setup.inks.ink, ...setup.inks.spots].flat(), MAX_INKS * 3)
    );
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    return !this.failed;
  }

  /** Instanced boxes (frame px, one value each) into the bound target, in order. */
  private drawBoxes(buffer: WebGLBuffer, count: number, size: Size): void {
    if (count === 0) return;
    const { gl } = this;
    const box = this.programs.box;
    gl.useProgram(box.program);
    gl.uniform2f(at(box, 'uSize'), size.width, size.height);
    gl.bindVertexArray(this.boxes.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 20, 0);
    gl.vertexAttribDivisor(0, 1);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 1, gl.FLOAT, false, 20, 16);
    gl.vertexAttribDivisor(1, 1);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, count);
    gl.bindVertexArray(null);
  }

  destroy(): void {
    const { gl } = this;
    this.dropTargets();
    gl.deleteTexture(this.linear);
    gl.deleteTexture(this.partners);
    gl.deleteTexture(this.encodeEdges);
    for (const texture of [this.lin, this.edges, this.coarse, this.shares, this.maps]) {
      gl.deleteTexture(texture);
    }
    gl.deleteTexture(this.frameTexture);
    for (const texture of this.models) gl.deleteTexture(texture);
    if (this.tile) gl.deleteTexture(this.tile);
    gl.deleteBuffer(this.boxes.regions);
    gl.deleteBuffer(this.boxes.images);
    gl.deleteBuffer(this.boxes.marks);
    gl.deleteBuffer(this.boxes.grounds);
    gl.deleteVertexArray(this.boxes.vao);
    for (const { program } of Object.values(this.programs)) gl.deleteProgram(program);
    // The context itself stays with the canvas: a later printer reuses it.
    gl.canvas.removeEventListener('webglcontextlost', this.onLost);
  }

  private resize(size: Size): void {
    const { gl } = this;
    const canvas = gl.canvas as HTMLCanvasElement;
    if (canvas.width !== size.width) canvas.width = size.width;
    if (canvas.height !== size.height) canvas.height = size.height;
    const sized = this.setup?.kind === 'blend' ? this.core : this.planes;
    if (sized?.size.width === size.width && sized.size.height === size.height) return;
    this.dropTargets();
    if (this.setup?.kind === 'blend') {
      const plane = () => this.target(gl.R8, gl.RED, gl.UNSIGNED_BYTE, size);
      const pair = () => this.target(gl.RG8, gl.RG, gl.UNSIGNED_BYTE, size);
      this.dom = plane();
      this.marks = plane();
      this.spread = plane();
      this.core = plane();
      this.unmapped = pair();
      this.grown = pair();
      this.keep = this.target(gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, size);
      this.rowCounts = this.target(gl.RGBA32F, gl.RGBA, gl.FLOAT, size);
      this.ground = plane();
      return;
    }
    this.ink = this.target(gl.RG8, gl.RG, gl.UNSIGNED_BYTE, size);
    this.model = this.target(gl.RG32F, gl.RG, gl.FLOAT, size);
    this.planes = this.target(gl.RGBA32F, gl.RGBA, gl.FLOAT, size);
    this.dom = this.target(gl.R8, gl.RED, gl.UNSIGNED_BYTE, size);
    this.marks = this.target(gl.R8, gl.RED, gl.UNSIGNED_BYTE, size);
    this.spread = this.target(gl.R8, gl.RED, gl.UNSIGNED_BYTE, size);
    this.core = this.target(gl.R8, gl.RED, gl.UNSIGNED_BYTE, size);
    const cell = Math.max(1, this.setup?.kind === 'separate' ? this.setup.cell : 1);
    // The lattice's centres over the frame at any anchor (0 to 2·cell - 1 each way).
    this.dots = this.target(gl.R8, gl.RED, gl.UNSIGNED_BYTE, {
      width: Math.floor((size.width + 2 * cell - 2) / cell) + 2,
      height: Math.floor((size.height + 2 * cell - 2) / cell) + 2,
    });
  }

  /** The model pass: each layer warped and resampled, crossfaded → the model plane. */
  private drawModel(model: ModelPrint, size: Size): void {
    const { gl } = this;
    const target = this.model;
    if (!target) return;
    const program = this.programs.model;
    gl.bindFramebuffer(gl.FRAMEBUFFER, target.framebuffer);
    gl.viewport(0, 0, size.width, size.height);
    gl.useProgram(program.program);
    this.bind(0, this.linear, at(program, 'uLinear'));
    gl.uniform3f(at(program, 'uLuminance'), ...LUMINANCE_ROW);
    this.bindModel(program, model, size, 1);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  /** The texture layers and where each goes now: `MODEL_WARP`'s uniforms, from unit `unit`. */
  private bindModel(program: Program, model: ModelPrint, size: Size, unit: number): void {
    const { gl } = this;
    const layers = [model.current, model.previous];
    layers.forEach((layer, index) => {
      this.bind(unit + index, this.models[layer?.slot ?? 0], at(program, `uModel${index}`));
    });
    const { visible } = model;
    const pxScale = pxScaleOf(visible, size);
    const range = (r: Rect) => rangeOf(r, visible, pxScale, size);
    const rect = (r: Rect) => [r.x, r.y, r.width, r.height];
    const on = new Int32Array(LAYERS);
    const sizes = new Int32Array(LAYERS * 2);
    const bases = new Float32Array(LAYERS * 4);
    const baseMaps = new Float32Array(LAYERS * 4);
    const baseRanges = new Int32Array(LAYERS * 4);
    const holeCounts = new Int32Array(LAYERS);
    const holes = new Int32Array(LAYERS * MAX_ANCHORS * 4);
    const pieceCounts = new Int32Array(LAYERS);
    const pieceRanges = new Int32Array(LAYERS * MAX_PIECES * 4);
    const pieceTargets = new Float32Array(LAYERS * MAX_PIECES * 4);
    const pieceMaps = new Float32Array(LAYERS * MAX_PIECES * 4);
    layers.forEach((layer, index) => {
      if (!layer) return;
      const modelSize = this.modelSizes[layer.slot];
      if (modelSize.width === 0) return;
      const { base, holes: cut, pieces } = layer.warp;
      on[index] = 1;
      sizes.set([modelSize.width, modelSize.height], index * 2);
      bases.set(rect(base.target), index * 4);
      baseMaps.set([...base.origin, ...base.scale], index * 4);
      baseRanges.set(range(base.target), index * 4);
      const kept = cut.slice(0, MAX_ANCHORS);
      holeCounts[index] = kept.length;
      kept.forEach((hole, k) => holes.set(range(hole), (index * MAX_ANCHORS + k) * 4));
      const drawn = pieces.slice(0, MAX_PIECES);
      pieceCounts[index] = drawn.length;
      drawn.forEach((piece, k) => {
        const slot = (index * MAX_PIECES + k) * 4;
        pieceRanges.set(range(piece.target), slot);
        pieceTargets.set(rect(piece.target), slot);
        // A blank piece maps nothing: scale 0.
        pieceMaps.set(isBlank(piece) ? [0, 0, 0, 0] : [...piece.origin, ...piece.scale], slot);
      });
    });
    gl.uniform1iv(at(program, 'uOn'), on);
    gl.uniform2iv(at(program, 'uModelSize'), sizes);
    gl.uniform4fv(at(program, 'uBase'), bases);
    gl.uniform4fv(at(program, 'uBaseMap'), baseMaps);
    gl.uniform4iv(at(program, 'uBaseRange'), baseRanges);
    gl.uniform1iv(at(program, 'uHoleCount'), holeCounts);
    gl.uniform4iv(at(program, 'uHoles'), holes);
    gl.uniform1iv(at(program, 'uPieceCount'), pieceCounts);
    gl.uniform4iv(at(program, 'uPieceRange'), pieceRanges);
    gl.uniform4fv(at(program, 'uPieceTarget'), pieceTargets);
    gl.uniform4fv(at(program, 'uPieceMap'), pieceMaps);
    gl.uniform2f(at(program, 'uVisible'), visible.x, visible.y);
    gl.uniform2f(at(program, 'uPxScale'), ...pxScale);
    // A layer that maps nothing weighs nothing; the other keeps its crossfade weight.
    gl.uniform1f(at(program, 'uMix'), Math.min(1, Math.max(0, model.mix)));
  }

  /**
   * The blend print (phases C, D): DOM marks → marks → core → per layer,
   * what its feather keeps → row counts → compose onto the canvas. With no
   * texture layer the compose pass prints the page as it is, and the mask
   * passes are skipped.
   */
  private printBlend(setup: BlendSetup, model: ModelPrint | null): boolean {
    const { gl, dom, marks, spread, core, unmapped, grown, keep, rowCounts, ground } = this;
    if (this.failed || !dom || !marks || !spread || !core || !unmapped || !grown || !keep) {
      return false;
    }
    if (!rowCounts || !ground) return false;
    const size = core.size;
    const layer = model?.current ?? model?.previous ?? null;
    const modelSize = layer ? this.modelSizes[layer.slot] : null;
    const textured = model !== null && modelSize !== null && modelSize.width > 0;
    const reach = textured ? reachOf(size, modelSize) : null;
    const frameUniforms = (program: Program) => {
      this.bind(0, this.frameTexture, at(program, 'uFrame'));
      gl.uniform2i(at(program, 'uFrameSize'), size.width, size.height);
    };

    if (model && reach) {
      gl.viewport(0, 0, size.width, size.height);
      // the DOM's marks, in paint order: a mark sets, an occluder clears
      gl.bindFramebuffer(gl.FRAMEBUFFER, dom.framebuffer);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      this.drawBoxes(this.boxes.marks, this.counts.marks, size);

      // marks
      const program = this.programs.marks;
      gl.bindFramebuffer(gl.FRAMEBUFFER, marks.framebuffer);
      gl.useProgram(program.program);
      frameUniforms(program);
      this.bind(1, this.partners, at(program, 'uPartners'));
      this.bind(2, dom.texture, at(program, 'uDom'));
      gl.uniform1i(at(program, 'uPaperLuma'), setup.paper ? lumaOf(...setup.paper) : -1);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      // where each layer maps nothing
      const presence = this.programs.unmapped;
      gl.bindFramebuffer(gl.FRAMEBUFFER, unmapped.framebuffer);
      gl.useProgram(presence.program);
      this.bindModel(presence, model, size, 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      // the core: marks grown along rows, then columns; each layer's kept
      // pixels: its unmapped grown by the feather, OR the core; counted along rows
      const box = this.programs.spread;
      gl.useProgram(box.program);
      gl.uniform2i(at(box, 'uFrameSize'), size.width, size.height);
      gl.uniform1f(at(box, 'uLevel'), 0.5);
      const pass = (
        from: Target,
        to: Target,
        step: [number, number],
        radius: number,
        count: boolean,
        also: Target | null = null
      ) => {
        gl.bindFramebuffer(gl.FRAMEBUFFER, to.framebuffer);
        this.bind(0, from.texture, at(box, 'uSource'));
        this.bind(1, (also ?? from).texture, at(box, 'uAlso'));
        gl.uniform1i(at(box, 'uHasAlso'), also ? 1 : 0);
        gl.uniform2i(at(box, 'uStep'), ...step);
        gl.uniform1i(at(box, 'uRadius'), radius);
        gl.uniform1i(at(box, 'uCount'), count ? 1 : 0);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      };
      pass(marks, spread, [1, 0], reach.rx, false);
      pass(spread, core, [0, 1], reach.ry, false);
      pass(unmapped, grown, [1, 0], reach.fx, false);
      pass(grown, keep, [0, 1], reach.fy, false, core);
      pass(keep, rowCounts, [1, 0], reach.fx, true);
    }
    // the grounds, in paint order, each its index over the root
    const grounded = model !== null && reach !== null && setup.paper !== null && !!model.grounds;
    if (grounded) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, ground.framebuffer);
      gl.viewport(0, 0, size.width, size.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      this.drawBoxes(this.boxes.grounds, this.counts.grounds, size);
      // Each ground's rows, uploaded before compose binds its units (an upload binds the active one).
      this.drawMoves(setup.terms, model);
    }

    // compose onto the canvas
    const program = this.programs.compose;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, size.width, size.height);
    gl.disable(gl.DITHER);
    gl.useProgram(program.program);
    frameUniforms(program);
    this.bind(1, this.linear, at(program, 'uLinear'));
    this.bind(2, this.encodeEdges, at(program, 'uEncode'));
    this.bind(3, core.texture, at(program, 'uCore'));
    this.bind(4, rowCounts.texture, at(program, 'uCounts'));
    gl.uniform1i(at(program, 'uHasModel'), reach ? 1 : 0);
    gl.uniform1i(at(program, 'uHasGrounds'), grounded ? 1 : 0);
    if (model && reach) {
      this.bindModel(program, model, size, 5);
      gl.uniform3fv(at(program, 'uToXyz'), RGB_TO_XYZ.flat());
      gl.uniform3fv(at(program, 'uToRgb'), XYZ_TO_RGB.flat());
      gl.uniform3f(at(program, 'uWhite'), ...WHITE);
      gl.uniform3f(at(program, 'uToWhite'), ...TO_WHITE);
      const { keepLuma, keepChroma, chromaHeadroom } = setup.terms;
      gl.uniform3f(at(program, 'uKeep'), keepLuma, keepChroma, keepChroma);
      gl.uniform3f(at(program, 'uRest'), 1 - keepLuma, 1 - keepChroma, 1 - keepChroma);
      gl.uniform1f(at(program, 'uHeadroom'), chromaHeadroom);
      gl.uniform1i(at(program, 'uFeather'), reach.fy);
      const window = (2 * reach.fx + 1) * (2 * reach.fy + 1);
      gl.uniform1f(at(program, 'uArea'), Math.fround(1 / window));
      gl.uniform1i(at(program, 'uWindow'), window);
      gl.uniform1i(at(program, 'uMixSteps'), mixStepsOf(model.mix));
      const unit = 5 + LAYERS;
      this.bind(unit, ground.texture, at(program, 'uGround'));
      this.bind(unit + 1, this.lin, at(program, 'uLin'));
      this.bind(unit + 2, this.edges, at(program, 'uEdges'));
      this.bind(unit + 3, this.coarse, at(program, 'uCoarse'));
      this.bind(unit + 4, this.shares, at(program, 'uShares'));
      this.bind(unit + 5, this.maps, at(program, 'uMaps'));
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    return !this.failed;
  }

  /**
   * Each ground's move for each case at this crossfade (phases F and G): its
   * shares and map onto its case's rows. A ground or case without tones
   * takes share 0 - its bytes stay. Moves are kept by tone and print for
   * this frame and the next, and a row is uploaded only when its move changes.
   */
  private drawMoves(terms: BlendTerms, model: ModelPrint): void {
    const { gl } = this;
    const page = model.grounds ?? new Map<number, Rgb>();
    const materialsOf = (layer: ModelLayer | null) => layer?.materials ?? null;
    const [current, previous] = [materialsOf(model.current), materialsOf(model.previous)];
    const built = new Map<string, GroundMove>();
    const moveOf = (tone: Rgb, printed: Rgb | null): [string, GroundMove] | null => {
      if (!printed) return null;
      const key = `${tone.join(',')}|${printed.join(',')}`;
      const move = built.get(key) ?? this.moves.get(key) ?? groundMoveOf(tone, printed);
      built.set(key, move);
      return [key, move];
    };
    const changed = [false, false, false];
    for (let index = 0; index < this.groundRows; index += 1) {
      const tone = page.get(index);
      const materials = [current?.get(index) ?? null, previous?.get(index) ?? null] as const;
      const prints = tone ? casePrintsOf(materials, model.mix, tone, terms) : NO_PRINTS;
      prints.forEach((printed, layerCase) => {
        const found = tone ? moveOf(tone, printed) : null;
        const key = found?.[0] ?? '';
        const row = layerCase * GROUND_ROWS + index;
        if (this.shownRows[row] === key) return;
        this.shownRows[row] = key;
        changed[layerCase] = true;
        this.shareRows.set(found?.[1].keep ?? NO_SHARES, row * 256);
        if (found) this.mapRows.set(found[1].map, row * MAP_WIDTH);
      });
    }
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    changed.forEach((dirty, layerCase) => {
      if (!dirty) return;
      const first = layerCase * GROUND_ROWS;
      const rows = this.groundRows;
      const shares = this.shareRows.subarray(first * 256, (first + rows) * 256);
      const maps = this.mapRows.subarray(first * MAP_WIDTH, (first + rows) * MAP_WIDTH);
      gl.bindTexture(gl.TEXTURE_2D, this.shares);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, first, 256, rows, gl.RED_INTEGER, gl.INT, shares);
      gl.bindTexture(gl.TEXTURE_2D, this.maps);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, first, MAP_WIDTH, rows, gl.RED_INTEGER, gl.INT, maps);
    });
    this.moves = built;
  }

  private dropTargets(): void {
    const all = [this.ink, this.model, this.planes, this.dots, this.dom, this.marks, this.spread];
    const blend = [this.core, this.unmapped, this.grown, this.keep, this.rowCounts, this.ground];
    for (const target of [...all, ...blend]) this.dropTarget(target);
    this.ink = this.model = this.planes = this.dots = null;
    this.dom = this.marks = this.spread = this.core = null;
    this.unmapped = this.grown = this.keep = this.rowCounts = this.ground = null;
  }

  private texture(filter: number): WebGLTexture {
    const { gl } = this;
    const texture = gl.createTexture();
    if (!texture) throw new Error('WebGL texture unavailable');
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return texture;
  }

  private dataTexture(
    internal: number,
    format: number,
    type: number,
    width: number,
    height: number,
    data: Float32Array
  ): WebGLTexture {
    const { gl } = this;
    const texture = this.texture(gl.NEAREST);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, internal, width, height, 0, format, type, data);
    return texture;
  }

  /** A 32-bit integer texture, read texel by texel; `data` null: zeros. */
  private intTexture(width: number, height: number, data: Int32Array | null): WebGLTexture {
    const { gl } = this;
    const texture = this.texture(gl.NEAREST);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32I, width, height, 0, gl.RED_INTEGER, gl.INT, data);
    return texture;
  }

  private target(internal: number, format: number, type: number, size: Size): Target {
    const { gl } = this;
    const texture = this.texture(gl.NEAREST);
    gl.texImage2D(gl.TEXTURE_2D, 0, internal, size.width, size.height, 0, format, type, null);
    const framebuffer = gl.createFramebuffer();
    if (!framebuffer) throw new Error('WebGL framebuffer unavailable');
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { texture, framebuffer, size };
  }

  private dropTarget(target: Target | null): void {
    if (!target) return;
    this.gl.deleteFramebuffer(target.framebuffer);
    this.gl.deleteTexture(target.texture);
  }

  private bind(unit: number, texture: WebGLTexture, location: WebGLUniformLocation | null): void {
    const { gl } = this;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.uniform1i(location, unit);
  }
}

/** A row of shares that hands every byte back: a ground with no move. */
const NO_SHARES = new Int32Array(256);
const NO_PRINTS = [null, null, null] as const;

const padded = (values: readonly number[], length: number): Float32Array => {
  const out = new Float32Array(length);
  out.set(values.slice(0, length));
  return out;
};
