/**
 * The fades' map (docs/RTD_ANIMATION.md §4): the document in cells of the
 * latent grid, each cell the share of its ink that shows (red) and its fade
 * table entry (green), drawn on the GPU from the paint-ordered rects
 * `fadesOf` lists - each rect over what came before it, as the page paints.
 * A document taller than the device's largest texture folds into columns
 * side by side. The layout and the quads are pure; the raster is the GL.
 */

import type { Rect } from '../layout';

export interface FadeLayout {
  /** Model px per cell. */
  readonly cell: number;
  /** Cells across the document, and down it. */
  readonly across: number;
  readonly total: number;
  /** Cells down a column of the map, and columns side by side. */
  readonly rows: number;
  readonly columns: number;
}

/** A rect drawn into the map: the share that shows, its table entry (0 none), the sheer it lies under (0 none). */
export interface FadeCell {
  readonly rect: Rect;
  readonly alpha: number;
  readonly entry: number;
  readonly sheer: number;
}

/**
 * The map's green holds a cell's table entry in its low bits and its
 * sheer's index in the rest: the table holds at most `FADE_ENTRY_LIMIT`
 * entries, and the map `FADE_SHEER_LIMIT` sheers.
 */
export const FADE_ENTRY_BITS = 5;
export const FADE_ENTRY_LIMIT = 1 << FADE_ENTRY_BITS;
export const FADE_SHEER_LIMIT = (1 << (8 - FADE_ENTRY_BITS)) - 1;

/** A cell's green as the map stores it: its entry and its sheer, in a byte. */
export const fadeGreen = (entry: number, sheer: number): number =>
  (entry + (sheer << FADE_ENTRY_BITS)) / 255;

/** How a document of `width` by `height` model px folds into a map no side of which passes `maxSide`; null where it cannot. */
export function fadeLayout(
  width: number,
  height: number,
  cell: number,
  maxSide: number
): FadeLayout | null {
  const across = Math.max(1, Math.ceil(width / cell));
  const total = Math.max(1, Math.ceil(height / cell));
  const rows = Math.min(total, maxSide);
  const columns = Math.ceil(total / rows);
  return across * columns > maxSide ? null : { cell, across, total, rows, columns };
}

/** Floats a vertex takes: its texel point, its share, its entry as the map stores it. */
export const FADE_VERTEX = 4;

/**
 * Two triangles a piece, in texel units, for each rect - grown out to whole
 * cells and cut where the map folds - in the rects' order.
 */
export function fadeQuads(cells: readonly FadeCell[], layout: FadeLayout): Float32Array {
  const pieces: number[] = [];
  for (const { rect, alpha, entry, sheer } of cells) {
    const x0 = Math.max(0, Math.floor(rect.x / layout.cell));
    const x1 = Math.min(layout.across, Math.ceil((rect.x + rect.width) / layout.cell));
    const y0 = Math.max(0, Math.floor(rect.y / layout.cell));
    const y1 = Math.min(layout.total, Math.ceil((rect.y + rect.height) / layout.cell));
    if (x1 <= x0 || y1 <= y0) continue;
    const stored = fadeGreen(entry, sheer);
    for (let column = Math.floor(y0 / layout.rows); column * layout.rows < y1; column += 1) {
      const top = Math.max(y0, column * layout.rows) - column * layout.rows;
      const bottom = Math.min(y1, (column + 1) * layout.rows) - column * layout.rows;
      const left = column * layout.across + x0;
      const right = column * layout.across + x1;
      const corner = (x: number, y: number) => [x, y, alpha, stored];
      pieces.push(
        ...corner(left, top),
        ...corner(right, top),
        ...corner(left, bottom),
        ...corner(left, bottom),
        ...corner(right, top),
        ...corner(right, bottom)
      );
    }
  }
  return Float32Array.from(pieces);
}

const RASTER_VERTEX = `#version 300 es
in vec2 at;
in vec2 value;
uniform vec2 size;
out vec2 stored;
void main() {
  stored = value;
  gl_Position = vec4(at / size * 2.0 - 1.0, 0.0, 1.0);
}`;

const RASTER_FRAGMENT = `#version 300 es
precision highp float;
in vec2 stored;
out vec4 colour;
void main() {
  colour = vec4(stored, 0.0, 1.0);
}`;

export interface FadeMap {
  /** The map's texture: RG8, a cell a texel; bound by the caller where it samples it. */
  readonly texture: WebGLTexture;
  /** Draws `cells` over a cleared map laid out as `layout`; leaves the context's program, vertex array, framebuffer and viewport to the caller. */
  draw(cells: readonly FadeCell[], layout: FadeLayout): void;
}

const shader = (gl: WebGL2RenderingContext, type: number, source: string): WebGLShader => {
  const made = gl.createShader(type);
  if (!made) throw new Error('shader');
  gl.shaderSource(made, source);
  gl.compileShader(made);
  if (!gl.getShaderParameter(made, gl.COMPILE_STATUS))
    throw new Error(gl.getShaderInfoLog(made) ?? 'shader');
  return made;
};

/** The map on `gl`, a cell of none until drawn. */
export function createFadeMap(gl: WebGL2RenderingContext): FadeMap {
  const program = gl.createProgram();
  gl.attachShader(program, shader(gl, gl.VERTEX_SHADER, RASTER_VERTEX));
  gl.attachShader(program, shader(gl, gl.FRAGMENT_SHADER, RASTER_FRAGMENT));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS))
    throw new Error(gl.getProgramInfoLog(program) ?? 'fade program');
  const size = gl.getUniformLocation(program, 'size');
  const vertices = gl.createVertexArray();
  const buffer = gl.createBuffer();
  gl.bindVertexArray(vertices);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  const stride = FADE_VERTEX * 4;
  const at = gl.getAttribLocation(program, 'at');
  const value = gl.getAttribLocation(program, 'value');
  gl.enableVertexAttribArray(at);
  gl.vertexAttribPointer(at, 2, gl.FLOAT, false, stride, 0);
  gl.enableVertexAttribArray(value);
  gl.vertexAttribPointer(value, 2, gl.FLOAT, false, stride, 8);
  const framebuffer = gl.createFramebuffer();
  let texture = gl.createTexture();
  let held = { width: 0, height: 0 };
  const allocate = (width: number, height: number) => {
    if (held.width === width && held.height === height) return;
    gl.deleteTexture(texture);
    texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RG8, width, height);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    held = { width, height };
    map.texture = texture;
  };
  const map: { texture: WebGLTexture; draw: FadeMap['draw'] } = {
    texture,
    draw(cells, layout) {
      const width = layout.across * layout.columns;
      const height = layout.rows;
      allocate(width, height);
      gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
      gl.viewport(0, 0, width, height);
      // A cell no rect reaches shows whole, in no entry.
      gl.clearColor(1, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
      const quads = fadeQuads(cells, layout);
      if (quads.length > 0) {
        gl.useProgram(program);
        gl.uniform2f(size, width, height);
        gl.bindVertexArray(vertices);
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.bufferData(gl.ARRAY_BUFFER, quads, gl.DYNAMIC_DRAW);
        gl.drawArrays(gl.TRIANGLES, 0, quads.length / FADE_VERTEX);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    },
  };
  allocate(1, 1);
  return map;
}
