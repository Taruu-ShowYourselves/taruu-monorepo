/**
 * The labels' map (docs/RTD_ANIMATION.md §4): for each labelled glyph - an
 * instrument whose strokes shimmer apart - the own opacity (red) and the
 * group (green) of the nearest stroke at each model px of its padded box,
 * drawn on the GPU: each stroke a quad over the box writing its distance as
 * depth, the nearest kept by the depth test. The glyphs' boxes pack into one
 * RG8 atlas in shelves. Nothing is uploaded: the map is drawn, as the fades'
 * map is. The layout and the quads are pure; the raster is the GL.
 */

import type { Rect } from '../layout';

/** A stroke as the labels measure it, in document model px. */
export type LabelStroke = (
  | {
      readonly shape: 'circle';
      readonly cx: number;
      readonly cy: number;
      readonly r: number;
      readonly filled: boolean;
    }
  | {
      readonly shape: 'segment';
      readonly x1: number;
      readonly y1: number;
      readonly x2: number;
      readonly y2: number;
    }
) & {
  /** Half its line's weight, model px. */
  readonly half: number;
  readonly group: number;
  /** Its own opacity: what it shows at before its group's delay, and under reduced motion. */
  readonly opacity: number;
};

/** A labelled glyph: its padded box in the document and its strokes. */
export interface LabelGlyph {
  readonly box: Rect;
  readonly strokes: readonly LabelStroke[];
}

/** Where each glyph's box lies in the atlas, and the atlas's size. */
export interface LabelLayout {
  readonly width: number;
  readonly height: number;
  readonly origins: readonly { readonly x: number; readonly y: number }[];
}

/** A glyph box's size in the atlas: whole texels. */
const sizeOf = ({ width, height }: Rect) => ({
  width: Math.max(1, Math.ceil(width)),
  height: Math.max(1, Math.ceil(height)),
});

/** The glyphs' boxes in shelves, left to right, no side past `maxSide`; null where they do not fit. */
export function labelLayout(glyphs: readonly LabelGlyph[], maxSide: number): LabelLayout | null {
  const origins: { x: number; y: number }[] = [];
  let x = 0;
  let y = 0;
  let shelf = 0;
  let width = 1;
  for (const glyph of glyphs) {
    const size = sizeOf(glyph.box);
    if (size.width > maxSide) return null;
    if (x + size.width > maxSide) {
      x = 0;
      y += shelf;
      shelf = 0;
    }
    origins.push({ x, y });
    x += size.width;
    width = Math.max(width, x);
    shelf = Math.max(shelf, size.height);
  }
  const height = Math.max(1, y + shelf);
  return height > maxSide ? null : { width, height, origins };
}

/** Floats a vertex takes: its atlas texel, its document point, the stroke's geometry and its terms. */
export const LABEL_VERTEX = 12;

/** A stroke's shape as the raster reads it: an outline circle, a filled one, a segment. */
const SHAPES = { ring: 0, disc: 1, segment: 2 } as const;

/** Two triangles over each glyph's atlas region for each of its strokes, in order. */
export function labelQuads(glyphs: readonly LabelGlyph[], layout: LabelLayout): Float32Array {
  const out: number[] = [];
  glyphs.forEach((glyph, i) => {
    const origin = layout.origins[i];
    if (!origin) return;
    const size = sizeOf(glyph.box);
    for (const stroke of glyph.strokes) {
      const geometry =
        stroke.shape === 'circle'
          ? [stroke.cx, stroke.cy, stroke.r, 0]
          : [stroke.x1, stroke.y1, stroke.x2, stroke.y2];
      const shape =
        stroke.shape === 'segment' ? SHAPES.segment : stroke.filled ? SHAPES.disc : SHAPES.ring;
      const terms = [shape, stroke.half, stroke.group, stroke.opacity];
      const corner = (dx: number, dy: number) => [
        origin.x + dx,
        origin.y + dy,
        glyph.box.x + dx,
        glyph.box.y + dy,
        ...geometry,
        ...terms,
      ];
      out.push(
        ...corner(0, 0),
        ...corner(size.width, 0),
        ...corner(0, size.height),
        ...corner(0, size.height),
        ...corner(size.width, 0),
        ...corner(size.width, size.height)
      );
    }
  });
  return Float32Array.from(out);
}

const RASTER_VERTEX = `#version 300 es
in vec2 at;
in vec2 doc;
in vec4 geometry;
in vec4 terms;
uniform vec2 size;
out vec2 point;
flat out vec4 stroke;
flat out vec4 term;
void main() {
  point = doc;
  stroke = geometry;
  term = terms;
  gl_Position = vec4(at / size * 2.0 - 1.0, 0.0, 1.0);
}`;

const RASTER_FRAGMENT = `#version 300 es
precision highp float;
in vec2 point;
flat in vec4 stroke;
flat in vec4 term;
uniform float reach;
out vec4 colour;
void main() {
  // The pixel's centre, in the document.
  vec2 p = point;
  float d;
  if (term.x < ${SHAPES.disc}.5) {
    float out_ = distance(p, stroke.xy) - stroke.z;
    d = term.x < ${SHAPES.ring}.5 ? abs(out_) - term.y : out_ - term.y;
  } else {
    vec2 a = stroke.xy;
    vec2 ab = stroke.zw - a;
    float t = clamp(dot(p - a, ab) / max(dot(ab, ab), 1e-6), 0.0, 1.0);
    d = distance(p, a + ab * t) - term.y;
  }
  gl_FragDepth = clamp(max(d, 0.0) / reach, 0.0, 1.0);
  colour = vec4(term.w, term.z / 255.0, 0.0, 1.0);
}`;

export interface LabelMap {
  /** The atlas: RG8, a model px a texel; bound by the caller where it samples it. */
  readonly texture: WebGLTexture;
  /** Draws `glyphs` into the atlas laid out as `layout`; leaves the context's program, vertex array, framebuffer, viewport and depth test to the caller, the depth test off. */
  draw(glyphs: readonly LabelGlyph[], layout: LabelLayout): void;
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

/** The atlas on `gl`, a texel of none until drawn. */
export function createLabelMap(gl: WebGL2RenderingContext): LabelMap {
  const program = gl.createProgram();
  gl.attachShader(program, shader(gl, gl.VERTEX_SHADER, RASTER_VERTEX));
  gl.attachShader(program, shader(gl, gl.FRAGMENT_SHADER, RASTER_FRAGMENT));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS))
    throw new Error(gl.getProgramInfoLog(program) ?? 'label program');
  const size = gl.getUniformLocation(program, 'size');
  const reach = gl.getUniformLocation(program, 'reach');
  const vertices = gl.createVertexArray();
  const buffer = gl.createBuffer();
  gl.bindVertexArray(vertices);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  const stride = LABEL_VERTEX * 4;
  (
    [
      ['at', 2, 0],
      ['doc', 2, 2],
      ['geometry', 4, 4],
      ['terms', 4, 8],
    ] as const
  ).forEach(([name, count, offset]) => {
    const location = gl.getAttribLocation(program, name);
    gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(location, count, gl.FLOAT, false, stride, offset * 4);
  });
  const framebuffer = gl.createFramebuffer();
  const depth = gl.createRenderbuffer();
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
    gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, width, height);
    held = { width, height };
    map.texture = texture;
  };
  const map: { texture: WebGLTexture; draw: LabelMap['draw'] } = {
    texture,
    draw(glyphs, layout) {
      allocate(layout.width, layout.height);
      gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
      gl.viewport(0, 0, layout.width, layout.height);
      // A texel no stroke reaches shows at its whole share, in the first group.
      gl.clearColor(1, 0, 0, 1);
      gl.clearDepth(1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      const quads = labelQuads(glyphs, layout);
      if (quads.length > 0) {
        gl.enable(gl.DEPTH_TEST);
        gl.depthFunc(gl.LESS);
        gl.useProgram(program);
        gl.uniform2f(size, layout.width, layout.height);
        gl.uniform1f(reach, Math.hypot(layout.width, layout.height));
        gl.bindVertexArray(vertices);
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.bufferData(gl.ARRAY_BUFFER, quads, gl.DYNAMIC_DRAW);
        gl.drawArrays(gl.TRIANGLES, 0, quads.length / LABEL_VERTEX);
        gl.disable(gl.DEPTH_TEST);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    },
  };
  allocate(1, 1);
  return map;
}
