/**
 * The local print on the GPU (docs/SITE_DIFFUSION.md §3a, phase A): the live
 * capture printed through the palette at display rate, in WebGL2. Pass for
 * pass it is `separateCpu` (`print-cpu.ts`), which is checked against the
 * service's own separation:
 *
 *   ink       the ink map's boxes → drum index (R) and photograph mask (G),
 *             drawn in paint order, nearest - the service's `_rasterise`
 *   classify  lightness (CIELAB L by the service's table), the midpoint
 *             rule, line and tone coverage → RGBA32F planes
 *   blocks    the page's ink reduced to the screen's cell grid (OR)
 *   print     3 × 3 block knockout, the screen (strict >, anchored to the
 *             document origin), coverage → paper + amount × drum
 *
 * Every intermediate is kept in frame pixels, row 0 = the frame's top; only
 * the last pass flips rows for the canvas. Nothing is read back to the CPU.
 */

import type { InkMapHeader } from './ink-map';
import { inkInstances } from './ink-raster';
import type { PrintInks } from './print-cpu';
import { L_SCALE, LUMINANCE_ROW, SRGB_LINEAR } from './print-lab';
import { SITE_DIFFUSION } from './params';

/** Black ink plus the service's most spot inks. */
const MAX_INKS = 1 + SITE_DIFFUSION.printMaxSpots;

const HEADER = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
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

const LIGHTNESS = `
uniform sampler2D uLinear;
uniform vec3 uLuminance;
const float EPSILON = ${((6 / 29) ** 3).toPrecision(9)};
const float SLOPE = ${(3 * (6 / 29) ** 2).toPrecision(9)};
const float OFFSET = ${(4 / 29).toPrecision(9)};
const float L_SCALE = ${L_SCALE.toPrecision(9)};
float linearOf(float channel) {
  return texelFetch(uLinear, ivec2(int(round(channel * 255.0)), 0), 0).r;
}
float lightnessOf(vec3 rgb) {
  float y = linearOf(rgb.r) * uLuminance.x + linearOf(rgb.g) * uLuminance.y
    + linearOf(rgb.b) * uLuminance.z;
  float f = y > EPSILON ? pow(y, 1.0 / 3.0) : y / SLOPE + OFFSET;
  return (116.0 * f - 16.0) * L_SCALE;
}`;

const CLASSIFY_FRAGMENT = `${HEADER}
${LIGHTNESS}
uniform sampler2D uFrame;
uniform sampler2D uInk;
uniform sampler2D uGenerated;
uniform bool uHasGenerated;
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
  float shown = uHasGenerated
    ? uKeep * light + uRest * lightnessOf(texture(uGenerated, uv).rgb)
    : light;
  float tone = clamp((uPaperLight - shown) / span, 0.0, 1.0);
  float line = clamp((uPaperLight - light) / span, 0.0, 1.0);
  planes = vec4(line, tone, float(drum), ink.g > 0.5 ? 1.0 : 0.0);
}`;

const BLOCKS_FRAGMENT = `${HEADER}
uniform sampler2D uPlanes;
uniform ivec2 uFrameSize;
uniform ivec2 uShift;
uniform int uCell;
uniform float uFirstLevel;
out vec4 inked;
void main() {
  ivec2 block = ivec2(gl_FragCoord.xy);
  float found = 0.0;
  for (int j = 0; j < uCell; j += 1) {
    for (int i = 0; i < uCell; i += 1) {
      ivec2 p = block * uCell + ivec2(i, j) - uShift;
      if (all(greaterThanEqual(p, ivec2(0))) && all(lessThan(p, uFrameSize))
        && texelFetch(uPlanes, p, 0).r > uFirstLevel) found = 1.0;
    }
  }
  inked = vec4(found);
}`;

const PRINT_FRAGMENT = `${HEADER}
uniform sampler2D uPlanes;
uniform sampler2D uBlocks;
uniform sampler2D uTile;
uniform ivec2 uFrameSize;
uniform ivec2 uBlocksSize;
uniform ivec2 uOrigin;
uniform ivec2 uShift;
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
    ivec2 block = (p + uShift) / uCell;
    for (int dy = -1; dy <= 1; dy += 1) {
      for (int dx = -1; dx <= 1; dx += 1) {
        ivec2 n = block + ivec2(dx, dy);
        if (all(greaterThanEqual(n, ivec2(0))) && all(lessThan(n, uBlocksSize))
          && texelFetch(uBlocks, n, 0).r > 0.5) clear = false;
      }
    }
    int period = 2 * uCell;
    ivec2 t = (p + uOrigin) % period;
    screened = value > texelFetch(uTile, t, 0).r ? 1.0 : 0.0;
  }
  screened = photo || clear ? screened : 0.0;
  float amount = photo ? screened : (drum > 0 ? line : max(line, screened));
  color = vec4((uPaper + amount * (uInk[drum] - uPaper)) / 255.0, 1.0);
}`;

/** What the print needs besides the frame: the inks, the screen, the model's share. */
export interface PrintSetup {
  readonly inks: PrintInks;
  /** `tileOf` the published ranks; null for an unscreened print. */
  readonly tile: Float32Array | null;
  readonly cell: number;
  readonly keepLuma: number;
  readonly paperLight: number;
  readonly inkLight: readonly number[];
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
  private readonly programs: Record<'box' | 'classify' | 'blocks' | 'print', Program>;
  private readonly linear: WebGLTexture;
  private readonly frameTexture: WebGLTexture;
  private frameSize: Size = { width: 0, height: 0 };
  private tile: WebGLTexture | null = null;
  private ink: Target | null = null;
  private planes: Target | null = null;
  private blocks: Target | null = null;
  private readonly boxes: {
    regions: WebGLBuffer;
    images: WebGLBuffer;
    vao: WebGLVertexArrayObject;
  };
  private counts = { regions: 0, images: 0 };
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
    const classify = compile(gl, FULL_VERTEX, CLASSIFY_FRAGMENT);
    const blocks = compile(gl, FULL_VERTEX, BLOCKS_FRAGMENT);
    const print = compile(gl, FULL_VERTEX, PRINT_FRAGMENT);
    if (!box || !classify || !blocks || !print) return null;
    return new GlPrinter(gl, { box, classify, blocks, print });
  }

  private constructor(
    gl: WebGL2RenderingContext,
    programs: Record<'box' | 'classify' | 'blocks' | 'print', Program>
  ) {
    this.gl = gl;
    this.programs = programs;
    gl.canvas.addEventListener('webglcontextlost', this.onLost);
    this.linear = this.dataTexture(gl.R32F, gl.RED, gl.FLOAT, 256, 1, SRGB_LINEAR);
    this.frameTexture = this.texture(gl.LINEAR);
    const regions = gl.createBuffer();
    const images = gl.createBuffer();
    const vao = gl.createVertexArray();
    if (!regions || !images || !vao) throw new Error('WebGL buffers unavailable');
    this.boxes = { regions, images, vao };
  }

  /** The context is gone: nothing more will print. */
  get failed(): boolean {
    return this.lost || this.gl.isContextLost();
  }

  configure(setup: PrintSetup): void {
    const { gl } = this;
    if (setup.cell !== this.setup?.cell) {
      // The block grid is sized by the cell: rebuilt with the next frame.
      for (const target of [this.ink, this.planes, this.blocks]) this.dropTarget(target);
      this.ink = this.planes = this.blocks = null;
    }
    this.setup = setup;
    if (this.tile) gl.deleteTexture(this.tile);
    this.tile = null;
    if (setup.tile && setup.cell >= 1) {
      const period = 2 * setup.cell;
      this.tile = this.dataTexture(gl.R32F, gl.RED, gl.FLOAT, period, period, setup.tile);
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

  /** The ink map for the frame now on the texture: boxes in frame px, paint order. */
  inkMap(header: Pick<InkMapHeader, 'regions' | 'images'>): void {
    const { gl } = this;
    const { regions, images } = inkInstances(header);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.boxes.regions);
    gl.bufferData(gl.ARRAY_BUFFER, regions, gl.DYNAMIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.boxes.images);
    gl.bufferData(gl.ARRAY_BUFFER, images, gl.DYNAMIC_DRAW);
    this.counts = { regions: header.regions.length, images: header.images.length };
  }

  /** Prints the uploaded frame; `origin` is its top-left in document px of the frame. */
  print(origin: readonly [number, number]): boolean {
    const { gl, setup, ink, planes, blocks } = this;
    if (this.failed || !setup || !ink || !planes || !blocks) return false;
    const size = planes.size;

    // ink: boxes → drum (R) and photograph (G)
    gl.bindFramebuffer(gl.FRAMEBUFFER, ink.framebuffer);
    gl.viewport(0, 0, size.width, size.height);
    gl.colorMask(true, true, true, true);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    const box = this.programs.box;
    gl.useProgram(box.program);
    gl.uniform2f(at(box, 'uSize'), size.width, size.height);
    gl.bindVertexArray(this.boxes.vao);
    const drawBoxes = (buffer: WebGLBuffer, count: number) => {
      if (count === 0) return;
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 20, 0);
      gl.vertexAttribDivisor(0, 1);
      gl.enableVertexAttribArray(1);
      gl.vertexAttribPointer(1, 1, gl.FLOAT, false, 20, 16);
      gl.vertexAttribDivisor(1, 1);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, count);
    };
    gl.colorMask(true, false, false, false);
    drawBoxes(this.boxes.regions, this.counts.regions);
    gl.colorMask(false, true, false, false);
    drawBoxes(this.boxes.images, this.counts.images);
    gl.colorMask(true, true, true, true);
    gl.bindVertexArray(null);

    // classify: lightness, drums, coverage
    const classify = this.programs.classify;
    gl.bindFramebuffer(gl.FRAMEBUFFER, planes.framebuffer);
    gl.useProgram(classify.program);
    this.bind(0, this.frameTexture, at(classify, 'uFrame'));
    this.bind(1, this.linear, at(classify, 'uLinear'));
    this.bind(2, ink.texture, at(classify, 'uInk'));
    gl.uniform1i(at(classify, 'uHasGenerated'), 0);
    gl.uniform2f(at(classify, 'uSize'), size.width, size.height);
    gl.uniform3f(at(classify, 'uLuminance'), ...LUMINANCE_ROW);
    gl.uniform1f(at(classify, 'uPaperLight'), setup.paperLight);
    gl.uniform1f(at(classify, 'uKeep'), setup.keepLuma);
    gl.uniform1f(at(classify, 'uRest'), 1 - setup.keepLuma);
    gl.uniform1fv(at(classify, 'uInkLight'), padded(setup.inkLight, MAX_INKS));
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    const cell = this.tile ? setup.cell : 0;
    const shift = cell >= 1 ? [origin[0] % cell, origin[1] % cell] : [0, 0];

    // blocks: the page's ink on the cell grid
    if (cell >= 1) {
      const program = this.programs.blocks;
      gl.bindFramebuffer(gl.FRAMEBUFFER, blocks.framebuffer);
      gl.viewport(0, 0, blocks.size.width, blocks.size.height);
      gl.useProgram(program.program);
      this.bind(0, planes.texture, at(program, 'uPlanes'));
      gl.uniform2i(at(program, 'uFrameSize'), size.width, size.height);
      gl.uniform2i(at(program, 'uShift'), shift[0], shift[1]);
      gl.uniform1i(at(program, 'uCell'), cell);
      gl.uniform1f(at(program, 'uFirstLevel'), 0.5 / (2 * cell) ** 2);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    // print: knockout, screen, inks - onto the canvas
    const program = this.programs.print;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, size.width, size.height);
    gl.useProgram(program.program);
    this.bind(0, planes.texture, at(program, 'uPlanes'));
    this.bind(1, blocks.texture, at(program, 'uBlocks'));
    this.bind(2, this.tile ?? this.linear, at(program, 'uTile'));
    gl.uniform2i(at(program, 'uFrameSize'), size.width, size.height);
    gl.uniform2i(at(program, 'uBlocksSize'), blocks.size.width, blocks.size.height);
    gl.uniform2i(at(program, 'uOrigin'), origin[0], origin[1]);
    gl.uniform2i(at(program, 'uShift'), shift[0], shift[1]);
    gl.uniform1i(at(program, 'uCell'), cell);
    gl.uniform3f(at(program, 'uPaper'), ...setup.inks.paper);
    gl.uniform3fv(
      at(program, 'uInk'),
      padded([setup.inks.ink, ...setup.inks.spots].flat(), MAX_INKS * 3)
    );
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    return !this.failed;
  }

  destroy(): void {
    const { gl } = this;
    for (const target of [this.ink, this.planes, this.blocks]) this.dropTarget(target);
    gl.deleteTexture(this.linear);
    gl.deleteTexture(this.frameTexture);
    if (this.tile) gl.deleteTexture(this.tile);
    gl.deleteBuffer(this.boxes.regions);
    gl.deleteBuffer(this.boxes.images);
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
    if (this.planes?.size.width === size.width && this.planes.size.height === size.height) return;
    for (const target of [this.ink, this.planes, this.blocks]) this.dropTarget(target);
    this.ink = this.target(gl.RG8, gl.RG, gl.UNSIGNED_BYTE, size);
    this.planes = this.target(gl.RGBA32F, gl.RGBA, gl.FLOAT, size);
    const cell = Math.max(1, this.setup?.cell ?? 1);
    // Room for any shift of the grid: one block more each way than the frame needs.
    this.blocks = this.target(gl.R8, gl.RED, gl.UNSIGNED_BYTE, {
      width: Math.ceil(size.width / cell) + 1,
      height: Math.ceil(size.height / cell) + 1,
    });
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

const padded = (values: readonly number[], length: number): Float32Array => {
  const out = new Float32Array(length);
  out.set(values.slice(0, length));
  return out;
};
