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
 *   blocks    the page's ink reduced to the screen's cell grid (OR)
 *   print     3 × 3 block knockout, the screen (strict >, anchored to the
 *             document origin), coverage → paper + amount × drum
 *
 * Every intermediate is kept in frame pixels, row 0 = the frame's top; only
 * the last pass flips rows for the canvas. Nothing is read back to the CPU.
 */

import type { InkMapHeader, Rect } from './ink-map';
import { inkInstances } from './ink-raster';
import type { ModelWarp } from './model-warp';
import type { PrintInks } from './print-cpu';
import { L_SCALE, LUMINANCE_ROW, SRGB_LINEAR } from './print-lab';
import { SITE_DIFFUSION } from './params';

/** Black ink plus the service's most spot inks. */
const MAX_INKS = 1 + SITE_DIFFUSION.printMaxSpots;
const MAX_ANCHORS = SITE_DIFFUSION.printMaxAnchors;
/** A texture layer: the newest model revision, and the one it fades in over. */
const LAYERS = 2;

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
float linearOfByte(float byte) {
  return texelFetch(uLinear, ivec2(int(byte), 0), 0).r;
}
/** L of an 8-bit sRGB pixel, channels as 0-255. */
float lightnessOfBytes(vec3 bytes) {
  float y = linearOfByte(bytes.r) * uLuminance.x + linearOfByte(bytes.g) * uLuminance.y
    + linearOfByte(bytes.b) * uLuminance.z;
  float f = y > EPSILON ? pow(y, 1.0 / 3.0) : y / SLOPE + OFFSET;
  return (116.0 * f - 16.0) * L_SCALE;
}
float lightnessOf(vec3 rgb) {
  return lightnessOfBytes(round(rgb * 255.0));
}`;

/**
 * The model's lightness at each print pixel: each layer warped from where its
 * frame stood to where the page is now, sampled by the print contract's
 * bilinear (float32, edges held, rounded half to even), then crossfaded. A
 * pixel no layer maps to is absent (G = 0): the page's own lightness prints.
 */
const MODEL_FRAGMENT = `${HEADER}
${LIGHTNESS}
const int MAX_ANCHORS = ${MAX_ANCHORS};
uniform sampler2D uModel0;
uniform sampler2D uModel1;
uniform int uOn[${LAYERS}];
uniform ivec2 uModelSize[${LAYERS}];
uniform vec4 uBase[${LAYERS}];
uniform vec4 uBaseMap[${LAYERS}];
uniform int uHoleCount[${LAYERS}];
uniform vec4 uHoles[${LAYERS * MAX_ANCHORS}];
uniform int uPatchCount[${LAYERS}];
uniform vec4 uPatchTarget[${LAYERS * MAX_ANCHORS}];
uniform vec4 uPatchMap[${LAYERS * MAX_ANCHORS}];
uniform vec2 uVisible;
uniform vec2 uPxScale;
uniform float uMix;
out vec4 model;
bool inside(vec2 v, vec4 r) {
  return v.x >= r.x && v.y >= r.y && v.x < r.x + r.z && v.y < r.y + r.w;
}
vec3 texel(sampler2D s, ivec2 at) {
  return round(texelFetch(s, at, 0).rgb * 255.0);
}
float sampled(sampler2D s, ivec2 size, vec2 position) {
  position = clamp(position, vec2(0.0), vec2(size - 1));
  vec2 corner = floor(position);
  ivec2 a = ivec2(corner);
  ivec2 b = min(a + 1, size - 1);
  vec2 f = position - corner;
  vec2 g = 1.0 - f;
  vec3 top = texel(s, a) * g.x + texel(s, ivec2(b.x, a.y)) * f.x;
  vec3 bottom = texel(s, ivec2(a.x, b.y)) * g.x + texel(s, b) * f.x;
  return lightnessOfBytes(clamp(roundEven(top * g.y + bottom * f.y), 0.0, 255.0));
}
vec2 layer(int i, sampler2D s, vec2 v) {
  if (uOn[i] == 0) return vec2(0.0);
  vec4 target = uBase[i];
  vec4 map = uBaseMap[i];
  bool patched = false;
  for (int k = 0; k < MAX_ANCHORS; k += 1) {
    if (k >= uPatchCount[i]) break;
    if (inside(v, uPatchTarget[i * MAX_ANCHORS + k])) {
      target = uPatchTarget[i * MAX_ANCHORS + k];
      map = uPatchMap[i * MAX_ANCHORS + k];
      patched = true;
    }
  }
  if (!patched) {
    if (!inside(v, target)) return vec2(0.0);
    for (int k = 0; k < MAX_ANCHORS; k += 1) {
      if (k >= uHoleCount[i]) break;
      if (inside(v, uHoles[i * MAX_ANCHORS + k])) return vec2(0.0);
    }
  }
  vec2 scaled = (v - target.xy) * map.zw;
  vec2 position = (map.xy + scaled) - 0.5;
  return vec2(sampled(s, uModelSize[i], position), 1.0);
}
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  vec2 v = uVisible + (vec2(p) + 0.5) * uPxScale;
  vec2 current = layer(0, uModel0, v);
  vec2 previous = layer(1, uModel1, v);
  if (current.y > 0.5 && previous.y > 0.5 && uMix < 1.0) {
    model = vec4(previous.x + (current.x - previous.x) * uMix, 1.0, 0.0, 0.0);
  } else {
    model = vec4(current.y > 0.5 ? current : previous, 0.0, 0.0);
  }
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
  float shown = model.y > 0.5 ? uKeep * light + uRest * model.x : light;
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

/** What the print needs besides the frame: the inks and the screen. */
export interface PrintSetup {
  readonly inks: PrintInks;
  /** `tileOf` the published ranks; null for an unscreened print. */
  readonly tile: Float32Array | null;
  readonly cell: number;
  readonly paperLight: number;
  readonly inkLight: readonly number[];
}

/** A model texture on one of the printer's two slots, and where it goes now. */
export interface ModelLayer {
  readonly slot: 0 | 1;
  readonly warp: ModelWarp;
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
  /** Share of the page's own lightness where the model is present. */
  readonly keepLuma: number;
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
  private readonly programs: Record<'box' | 'model' | 'classify' | 'blocks' | 'print', Program>;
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
    const model = compile(gl, FULL_VERTEX, MODEL_FRAGMENT);
    const classify = compile(gl, FULL_VERTEX, CLASSIFY_FRAGMENT);
    const blocks = compile(gl, FULL_VERTEX, BLOCKS_FRAGMENT);
    const print = compile(gl, FULL_VERTEX, PRINT_FRAGMENT);
    if (!box || !model || !classify || !blocks || !print) return null;
    return new GlPrinter(gl, { box, model, classify, blocks, print });
  }

  private constructor(
    gl: WebGL2RenderingContext,
    programs: Record<'box' | 'model' | 'classify' | 'blocks' | 'print', Program>
  ) {
    this.gl = gl;
    this.programs = programs;
    gl.canvas.addEventListener('webglcontextlost', this.onLost);
    this.linear = this.dataTexture(gl.R32F, gl.RED, gl.FLOAT, 256, 1, SRGB_LINEAR);
    this.frameTexture = this.texture(gl.LINEAR);
    // Model textures are read texel by texel: the contract resamples, not the sampler.
    this.models = [this.texture(gl.NEAREST), this.texture(gl.NEAREST)];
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
      for (const target of [this.ink, this.model, this.planes, this.blocks]) {
        this.dropTarget(target);
      }
      this.ink = this.model = this.planes = this.blocks = null;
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

  /**
   * Prints the uploaded frame; `origin` is its top-left in document px of the
   * frame. With `model`, the model's lightness takes its share where present.
   */
  print(origin: readonly [number, number], model: ModelPrint | null = null): boolean {
    const { gl, setup, ink, planes, blocks } = this;
    if (this.failed || !setup || !ink || !planes || !blocks || !this.model) return false;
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
    for (const target of [this.ink, this.model, this.planes, this.blocks]) this.dropTarget(target);
    gl.deleteTexture(this.linear);
    gl.deleteTexture(this.frameTexture);
    for (const texture of this.models) gl.deleteTexture(texture);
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
    for (const target of [this.ink, this.model, this.planes, this.blocks]) this.dropTarget(target);
    this.ink = this.target(gl.RG8, gl.RG, gl.UNSIGNED_BYTE, size);
    this.model = this.target(gl.RG32F, gl.RG, gl.FLOAT, size);
    this.planes = this.target(gl.RGBA32F, gl.RGBA, gl.FLOAT, size);
    const cell = Math.max(1, this.setup?.cell ?? 1);
    // Room for any shift of the grid: one block more each way than the frame needs.
    this.blocks = this.target(gl.R8, gl.RED, gl.UNSIGNED_BYTE, {
      width: Math.ceil(size.width / cell) + 1,
      height: Math.ceil(size.height / cell) + 1,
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
    const layers = [model.current, model.previous];
    layers.forEach((layer, index) => {
      this.bind(1 + index, this.models[layer?.slot ?? 0], at(program, `uModel${index}`));
    });
    const on = new Int32Array(LAYERS);
    const sizes = new Int32Array(LAYERS * 2);
    const bases = new Float32Array(LAYERS * 4);
    const baseMaps = new Float32Array(LAYERS * 4);
    const holeCounts = new Int32Array(LAYERS);
    const holes = new Float32Array(LAYERS * MAX_ANCHORS * 4);
    const patchCounts = new Int32Array(LAYERS);
    const patchTargets = new Float32Array(LAYERS * MAX_ANCHORS * 4);
    const patchMaps = new Float32Array(LAYERS * MAX_ANCHORS * 4);
    const rect = (r: Rect) => [r.x, r.y, r.width, r.height];
    layers.forEach((layer, index) => {
      if (!layer) return;
      const modelSize = this.modelSizes[layer.slot];
      if (modelSize.width === 0) return;
      const { base, holes: cut, patches } = layer.warp;
      on[index] = 1;
      sizes.set([modelSize.width, modelSize.height], index * 2);
      bases.set(rect(base.target), index * 4);
      baseMaps.set([...base.origin, ...base.scale], index * 4);
      const kept = cut.slice(0, MAX_ANCHORS);
      holeCounts[index] = kept.length;
      kept.forEach((hole, k) => holes.set(rect(hole), (index * MAX_ANCHORS + k) * 4));
      const drawn = patches.slice(0, MAX_ANCHORS);
      patchCounts[index] = drawn.length;
      drawn.forEach((patch, k) => {
        patchTargets.set(rect(patch.target), (index * MAX_ANCHORS + k) * 4);
        patchMaps.set([...patch.origin, ...patch.scale], (index * MAX_ANCHORS + k) * 4);
      });
    });
    gl.uniform1iv(at(program, 'uOn'), on);
    gl.uniform2iv(at(program, 'uModelSize'), sizes);
    gl.uniform4fv(at(program, 'uBase'), bases);
    gl.uniform4fv(at(program, 'uBaseMap'), baseMaps);
    gl.uniform1iv(at(program, 'uHoleCount'), holeCounts);
    gl.uniform4fv(at(program, 'uHoles'), holes);
    gl.uniform1iv(at(program, 'uPatchCount'), patchCounts);
    gl.uniform4fv(at(program, 'uPatchTarget'), patchTargets);
    gl.uniform4fv(at(program, 'uPatchMap'), patchMaps);
    const { visible } = model;
    gl.uniform2f(at(program, 'uVisible'), visible.x, visible.y);
    gl.uniform2f(
      at(program, 'uPxScale'),
      Math.fround(visible.width / size.width),
      Math.fround(visible.height / size.height)
    );
    gl.uniform1f(at(program, 'uMix'), model.previous ? Math.min(1, Math.max(0, model.mix)) : 1);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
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
