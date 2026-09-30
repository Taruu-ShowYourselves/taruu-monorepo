/**
 * The separation's rules on the GPU (docs/SITE_DIFFUSION.md §3a,
 * docs/REAL_TIME_DIFFUSION_UI.md §13.2a): the contract's lightness, the
 * screen's dot lattice, a mask grown along one axis, and the whole-dot cut -
 * each the CPU reference's (`separate.ts`) pass for pass. The site's printer
 * and the canvas's presenter build their passes from these chunks.
 */

import { L_SCALE, ROOT_STEPS, rootSeedOf } from './lab';

export const HEADER = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
precision highp isampler2D;
`;

/** One triangle over the whole target. */
export const FULL_VERTEX = `${HEADER}
void main() {
  vec2 corner = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0);
}`;

/**
 * The contract's roots (print-lab.ts `inverseRoot`): Newton steps from a bit
 * seed, in sums and products alone - never pow, sqrt or a division, whose
 * results differ between GPUs.
 */
export const ROOTS = `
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

export const LIGHTNESS = `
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
 * The screen's dot a tile pixel belongs to (`screen.screen_dots`): the nearest
 * centre of the lattice {(i·cell, j·cell) : i + j even}, the upper one on a
 * diamond's edge. Tile coordinates are non-negative, so division is exact.
 */
export const SCREEN_DOT = `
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
export const DOTS_FRAGMENT = `${HEADER}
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

/**
 * One axis of a box over binary planes (RGBA; nothing outside the frame):
 * whether any pixel within the radius is set - above `uLevel` - or how many
 * are. A grown plane with `uAlso` (the core) writes two: RG set wherever the
 * core is too, BA as grown alone.
 */
export const SPREAD_FRAGMENT = `${HEADER}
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
