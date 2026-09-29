/**
 * The presenter (docs/REAL_TIME_DIFFUSION_UI.md §7): one WebGL2 canvas that
 * shows model keyframes and nothing else. Keyframes live as layers of one
 * texture array at the frame size; each fragment maps display -> document
 * (scroll, then the lift in document space) and takes a convex combination of
 * the frames covering it - weight 1 inside a frame's clip, a crossfade as two
 * layers weighted (1 - t), t. No colour is computed; nothing but keyframes is
 * uploaded; a pixel no frame covers presents nothing.
 */

import type { Rect } from '../layout';
import { RUNTIME } from './limits';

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

/** A box in document model px, magnified at its centre; positive lifts, negative presses. */
export interface Lift {
  readonly box: Rect;
  readonly amount: number;
}

export interface Scene {
  /** The document's top-left on screen, model px. */
  readonly scroll: { readonly x: number; readonly y: number };
  /** The viewport in model px. */
  readonly viewport: { readonly width: number; readonly height: number };
  readonly frames: readonly Shown[];
  readonly lift: Lift | null;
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

const FRAGMENT = `#version 300 es
precision highp float;
precision highp sampler2DArray;
in vec2 display;
uniform sampler2DArray frames;
uniform vec2 scroll;
uniform vec2 viewport;
uniform int count;
uniform vec4 rects[${LAYERS}];
uniform vec2 clips[${LAYERS}];
uniform vec2 sizes[${LAYERS}];
uniform float weights[${LAYERS}];
uniform int layers[${LAYERS}];
uniform int covers[${LAYERS}];
uniform vec4 liftBox;
uniform float liftAmount;
uniform float liftTaper;
out vec4 colour;

vec2 lifted(vec2 p) {
  if (liftAmount == 0.0 || p.x < liftBox.x || p.y < liftBox.y || p.x > liftBox.z || p.y > liftBox.w) return p;
  vec2 centre = (liftBox.xy + liftBox.zw) * 0.5;
  vec2 extentHalf = (liftBox.zw - liftBox.xy) * 0.5;
  vec2 q = abs(p - centre) / extentHalf;
  float taper = smoothstep(0.0, liftTaper, 1.0 - max(q.x, q.y));
  return centre + (p - centre) / (1.0 + liftAmount * taper);
}

void main() {
  vec2 onScreen = display * viewport;
  vec2 p = lifted(scroll + onScreen);
  vec4 sum = vec4(0.0);
  float total = 0.0;
  for (int i = 0; i < ${LAYERS}; i++) {
    if (i >= count) break;
    vec4 r = rects[i];
    // A covering frame is read where the pixel is on screen, unlifted.
    vec2 q = covers[i] == 1 ? onScreen : p;
    if (q.x < r.x || q.x >= r.x + r.z || q.y < clips[i].x || q.y >= clips[i].y) continue;
    // The layer holds the frame's painting in its top-left sizes[i] share.
    vec2 uv = (q - r.xy) / r.zw * sizes[i];
    vec4 painted = texture(frames, vec3(uv, float(layers[i])));
    if (covers[i] == 1) {
      // Covering frames come first: the first one over a pixel is the pixel,
      // crossfaded in over whatever it covers.
      colour = vec4(mix(sum.rgb / max(total, 1.0), painted.rgb, weights[i]), 1.0);
      if (total == 0.0) colour = vec4(painted.rgb, 1.0);
      return;
    }
    sum += weights[i] * painted;
    total += weights[i];
  }
  colour = total > 0.0 ? vec4(sum.rgb / total, 1.0) : vec4(0.0);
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

export function createPresenter(canvas: HTMLCanvasElement): Presenter {
  const gl = canvas.getContext('webgl2', {
    alpha: true,
    antialias: false,
    premultipliedAlpha: true,
  });
  if (!gl) throw new Error('WebGL2 is unavailable');
  const program = gl.createProgram();
  gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, VERTEX));
  gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, FRAGMENT));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw new Error(gl.getProgramInfoLog(program) ?? 'program');
  }
  gl.useProgram(program);
  gl.bindVertexArray(gl.createVertexArray());
  const at = (name: string) => gl.getUniformLocation(program, name);
  const u = {
    frames: at('frames'),
    scroll: at('scroll'),
    viewport: at('viewport'),
    count: at('count'),
    rects: at('rects'),
    clips: at('clips'),
    sizes: at('sizes'),
    weights: at('weights'),
    layers: at('layers'),
    covers: at('covers'),
    liftBox: at('liftBox'),
    liftAmount: at('liftAmount'),
    liftTaper: at('liftTaper'),
  };
  gl.uniform1i(u.frames, 0);
  gl.uniform1f(u.liftTaper, RUNTIME.present.liftTaper);

  let array: WebGLTexture | null = null;
  let size = { width: 0, height: 0 };
  let layerCount = 0;
  /** Each layer's painted share of its size, x and y. */
  const painted = new Float32Array(LAYERS * 2);
  const free: number[] = [];

  const rects = new Float32Array(LAYERS * 4);
  const clips = new Float32Array(LAYERS * 2);
  const sizes = new Float32Array(LAYERS * 2);
  const weights = new Float32Array(LAYERS);
  const layers = new Int32Array(LAYERS);
  const covers = new Int32Array(LAYERS);

  return {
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
    draw(scene) {
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      if (!array || scene.frames.length === 0) return;
      const shown = drawOrder(scene.frames).slice(0, LAYERS);
      shown.forEach(({ held, rect, clip, weight, covers: covering }, i) => {
        rects.set([rect.x, rect.y, rect.width, rect.height], i * 4);
        clips.set([clip.top, clip.bottom], i * 2);
        sizes.set([painted[held.layer * 2] ?? 1, painted[held.layer * 2 + 1] ?? 1], i * 2);
        weights[i] = weight;
        layers[i] = held.layer;
        covers[i] = covering ? 1 : 0;
      });
      gl.uniform2f(u.scroll, scene.scroll.x, scene.scroll.y);
      gl.uniform2f(u.viewport, scene.viewport.width, scene.viewport.height);
      gl.uniform1i(u.count, shown.length);
      gl.uniform4fv(u.rects, rects);
      gl.uniform2fv(u.clips, clips);
      gl.uniform2fv(u.sizes, sizes);
      gl.uniform1fv(u.weights, weights);
      gl.uniform1iv(u.layers, layers);
      gl.uniform1iv(u.covers, covers);
      const lift = scene.lift;
      if (lift) {
        const { x, y, width, height } = lift.box;
        gl.uniform4f(u.liftBox, x, y, x + width, y + height);
        gl.uniform1f(u.liftAmount, lift.amount);
      } else gl.uniform1f(u.liftAmount, 0);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, array);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  };
}
