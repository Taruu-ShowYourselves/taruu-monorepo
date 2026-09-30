/**
 * The live print (docs/REAL_TIME_DIFFUSION_UI.md §13.2a): the site's riso
 * separation run by the presenter at display rate over its own composite.
 * The composite is the page - keyframes printed line-only by the painter,
 * their ink flagged in alpha - and the model is the live texture of the
 * viewport. Off the ink, the texture's tone at the model's share is screened
 * in whole dots cut clear of the ink; everywhere else the composite shows as
 * composed, its colour effects kept. The rules are the site's (`@sync/print`):
 * the lattice, the grow, the whole-dot cut, the contract's lightness; the
 * core and the dots are kept on a CSS px grid, so the cell is the site's.
 */

import {
  DOTS_FRAGMENT,
  FULL_VERTEX,
  HEADER,
  LIGHTNESS,
  SCREEN_DOT,
  SPREAD_FRAGMENT,
} from '@sync/print/glsl';
import { LUMINANCE_ROW, SRGB_LINEAR } from '@sync/print/lab';
import type { Rgb } from '@sync/print/separate';
import type { Rect } from '../layout';

/** A live texture as the presenter shows it: its slot and the document rect it was asked of, model px. */
export interface ShownTexture {
  readonly slot: 0 | 1;
  readonly rect: Rect;
}

/** What the live print needs this frame. */
export interface ShownPrint {
  readonly paper: Rgb;
  readonly ink: Rgb;
  readonly cell: number;
  readonly keepLuma: number;
  /** The screen tile, (2·cell)², row-major. */
  readonly tile: Float32Array;
  /** Ranks a dot can print (`screenReach`). */
  readonly reach: number;
  /** CSS px a model px spans: the page's zoom inverted. */
  readonly cssPerModel: number;
  /** The newest texture first, then the one it crossfades in over. */
  readonly textures: readonly ShownTexture[];
  /** The newest texture's share of the crossfade. */
  readonly mix: number;
}

interface Target {
  readonly texture: WebGLTexture;
  readonly framebuffer: WebGLFramebuffer;
  readonly width: number;
  readonly height: number;
}

interface Program {
  readonly program: WebGLProgram;
  readonly at: (name: string) => WebGLUniformLocation | null;
}

/**
 * The composite's alpha: nothing (0), the page's ink (a half), its paper
 * (whole) - the presenter flags each pixel as it composes it.
 */
export const COMPOSITE_ALPHA = { nothing: 0, ink: 0.5, paper: 1 } as const;

/**
 * The page's ink on the CSS grid: a CSS px is ink where any device px of it
 * the composite flagged is, row 0 the top.
 */
const INK_FRAGMENT = `${HEADER}
uniform sampler2D uComposite;
uniform ivec2 uDeviceSize;
uniform float uDevicePerCss;
out vec4 ink;
void main() {
  ivec2 q = ivec2(gl_FragCoord.xy);
  int from = int(floor(float(q.y) * uDevicePerCss));
  int to = max(from + 1, int(ceil(float(q.y + 1) * uDevicePerCss)));
  int left = int(floor(float(q.x) * uDevicePerCss));
  int right = max(left + 1, int(ceil(float(q.x + 1) * uDevicePerCss)));
  float found = 0.0;
  for (int y = from; y < to; y += 1) {
    for (int x = left; x < right; x += 1) {
      ivec2 d = ivec2(x, uDeviceSize.y - 1 - y);
      if (any(lessThan(d, ivec2(0))) || any(greaterThanEqual(d, uDeviceSize))) continue;
      float flag = texelFetch(uComposite, d, 0).a;
      if (flag > 0.25 && flag < 0.75) found = 1.0;
    }
  }
  ink = vec4(found);
}`;

/** Onto the canvas: the composite, or a whole dot of the live texture's tone where the screen prints one. */
const PRINT_FRAGMENT = `${HEADER}
${LIGHTNESS}
${SCREEN_DOT}
uniform sampler2D uComposite;
uniform sampler2D uCore;
uniform sampler2D uDots;
uniform sampler2D uTile;
uniform sampler2D uTexture0;
uniform sampler2D uTexture1;
uniform int uTextures;
uniform vec4 uRect0;
uniform vec4 uRect1;
uniform float uMix;
uniform ivec2 uDeviceSize;
uniform ivec2 uCssSize;
uniform float uCssPerDevice;
uniform vec2 uScroll;
uniform vec2 uViewport;
uniform ivec2 uAnchor;
uniform int uCell;
uniform float uRest;
uniform vec3 uInk;
uniform vec3 uPaper;
out vec4 colour;
float lightAt(sampler2D texture0, vec4 rect, vec2 at, out bool inside) {
  vec2 uv = (at - rect.xy) / rect.zw;
  inside = all(greaterThanEqual(uv, vec2(0.0))) && all(lessThan(uv, vec2(1.0)));
  return inside ? lightnessOf(texture(texture0, uv).rgb) : 0.0;
}
void main() {
  ivec2 g = ivec2(gl_FragCoord.xy);
  vec4 page = texelFetch(uComposite, g, 0);
  // Nothing composed: nothing presented; the page's ink: as composed.
  colour = page.a < 0.25 ? vec4(0.0) : vec4(page.rgb, 1.0);
  if (uTextures == 0 || page.a < 0.75) return;
  ivec2 d = ivec2(g.x, uDeviceSize.y - 1 - g.y);
  ivec2 q = min(ivec2(floor((vec2(d) + 0.5) * uCssPerDevice)), uCssSize - 1);
  ivec2 t = q + uAnchor;
  if (texelFetch(uCore, q, 0).r > 0.5 || texelFetch(uDots, dotOf(t, uCell), 0).r > 0.5) return;
  vec2 at = uScroll + (vec2(d) + 0.5) / vec2(uDeviceSize) * uViewport;
  bool in0;
  bool in1;
  float l0 = lightAt(uTexture0, uRect0, at, in0);
  float l1 = uTextures > 1 ? lightAt(uTexture1, uRect1, at, in1) : 0.0;
  if (uTextures < 2) in1 = false;
  if (!in0 && !in1) return;
  float model = in0 && in1 ? mix(l1, l0, uMix) : in0 ? l0 : l1;
  // The page's own paper here, and the drum farther from it: the ink on a
  // light paper, the paper on the ink's own.
  float paper = lightnessOf(page.rgb);
  float inkLight = lightnessOf(uInk / 255.0);
  float paperLight = lightnessOf(uPaper / 255.0);
  bool light = abs(paper - inkLight) >= abs(paper - paperLight);
  vec3 drum = light ? uInk : uPaper;
  float span = paper - (light ? inkLight : paperLight);
  span = span < 0.0 ? min(span, -1.0) : max(span, 1.0);
  float tone = clamp(uRest * (paper - model) / span, 0.0, 1.0);
  int period = 2 * uCell;
  if (tone > texelFetch(uTile, t % period, 0).r) colour = vec4(drum / 255.0, 1.0);
}`;

function program(gl: WebGL2RenderingContext, fragment: string): Program {
  const shader = (kind: number, source: string) => {
    const made = gl.createShader(kind);
    if (!made) throw new Error('WebGL shader unavailable');
    gl.shaderSource(made, source);
    gl.compileShader(made);
    if (!gl.getShaderParameter(made, gl.COMPILE_STATUS)) {
      throw new Error(gl.getShaderInfoLog(made) ?? 'shader');
    }
    return made;
  };
  const made = gl.createProgram();
  gl.attachShader(made, shader(gl.VERTEX_SHADER, FULL_VERTEX));
  gl.attachShader(made, shader(gl.FRAGMENT_SHADER, fragment));
  gl.linkProgram(made);
  if (!gl.getProgramParameter(made, gl.LINK_STATUS)) {
    throw new Error(gl.getProgramInfoLog(made) ?? 'program');
  }
  return { program: made, at: (name) => gl.getUniformLocation(made, name) };
}

export interface Riso {
  /** Binds the composite as the target the presenter draws into, sized to the canvas. */
  begin(): void;
  /** The passes, onto the canvas. */
  finish(print: ShownPrint, scroll: { x: number; y: number }, viewport: Rect): void;
  /** Holds a live texture in its slot. */
  texture(slot: 0 | 1, source: TexImageSource): void;
  /** The last composite downsampled to `width` across, RGBA rows top first, once the GPU has it; none before one is drawn. */
  sample(width: number): Promise<{ rgba: Uint8Array; width: number; height: number } | null>;
}

export function createRiso(gl: WebGL2RenderingContext, canvas: HTMLCanvasElement): Riso {
  const ink = program(gl, INK_FRAGMENT);
  const spread = program(gl, SPREAD_FRAGMENT);
  const dots = program(gl, DOTS_FRAGMENT);
  const print = program(gl, PRINT_FRAGMENT);

  const texture = (filter: number): WebGLTexture => {
    const made = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, made);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return made;
  };
  const target = (internal: number, format: number, width: number, height: number): Target => {
    const made = texture(gl.NEAREST);
    gl.texImage2D(gl.TEXTURE_2D, 0, internal, width, height, 0, format, gl.UNSIGNED_BYTE, null);
    const framebuffer = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, made, 0);
    return { texture: made, framebuffer, width, height };
  };
  const drop = (old: Target | null) => {
    if (!old) return;
    gl.deleteFramebuffer(old.framebuffer);
    gl.deleteTexture(old.texture);
  };

  const linear = texture(gl.NEAREST);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, SRGB_LINEAR.length, 1, 0, gl.RED, gl.FLOAT, SRGB_LINEAR);
  const tile = texture(gl.NEAREST);
  let tileOf: Float32Array | null = null;
  const textures = [texture(gl.LINEAR), texture(gl.LINEAR)] as const;

  let composite: Target | null = null;
  let css: { ink: Target; marks: Target; spread: Target; core: Target; dots: Target } | null =
    null;
  let cssKey = '';

  const bind = (unit: number, source: WebGLTexture, location: WebGLUniformLocation | null) => {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, source);
    gl.uniform1i(location, unit);
  };
  const full = (to: Target | null, width: number, height: number) => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, to ? to.framebuffer : null);
    gl.viewport(0, 0, width, height);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  return {
    begin() {
      if (composite?.width !== canvas.width || composite.height !== canvas.height) {
        drop(composite);
        composite = target(gl.RGBA8, gl.RGBA, canvas.width, canvas.height);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, composite.framebuffer);
      gl.viewport(0, 0, canvas.width, canvas.height);
    },
    finish(shown, scroll, viewport) {
      if (!composite) return;
      const { cell } = shown;
      const devicePerCss = canvas.width / (viewport.width * shown.cssPerModel);
      const cssWidth = Math.max(1, Math.ceil(canvas.width / devicePerCss));
      const cssHeight = Math.max(1, Math.ceil(canvas.height / devicePerCss));
      const key = `${cssWidth}x${cssHeight}:${cell}`;
      if (!css || key !== cssKey) {
        if (css) Object.values(css).forEach(drop);
        const plane = () => target(gl.R8, gl.RED, cssWidth, cssHeight);
        css = {
          ink: plane(),
          marks: plane(),
          spread: plane(),
          core: plane(),
          dots: target(
            gl.R8,
            gl.RED,
            Math.floor((cssWidth + 2 * cell - 2) / cell) + 2,
            Math.floor((cssHeight + 2 * cell - 2) / cell) + 2
          ),
        };
        cssKey = key;
      }
      if (shown.tile !== tileOf) {
        tileOf = shown.tile;
        gl.bindTexture(gl.TEXTURE_2D, tile);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, 2 * cell, 2 * cell, 0, gl.RED, gl.FLOAT, shown.tile);
      }
      const period = 2 * cell;
      const scrollCss = scroll.y * shown.cssPerModel;
      const across = scroll.x * shown.cssPerModel;
      const anchor = [
        ((Math.floor(across) % period) + period) % period,
        ((Math.floor(scrollCss) % period) + period) % period,
      ] as const;

      // ink: the composite's flagged ink on the CSS grid
      gl.useProgram(ink.program);
      bind(0, composite.texture, ink.at('uComposite'));
      gl.uniform2i(ink.at('uDeviceSize'), canvas.width, canvas.height);
      gl.uniform1f(ink.at('uDevicePerCss'), devicePerCss);
      full(css.ink, cssWidth, cssHeight);

      // core: the ink grown along rows by a cell (past a line's end), OR the
      // ink grown by a pixel, rows then columns - the site's for vouched marks
      gl.useProgram(spread.program);
      gl.uniform2i(spread.at('uFrameSize'), cssWidth, cssHeight);
      gl.uniform1i(spread.at('uCount'), 0);
      const pass = (
        from: Target,
        to: Target,
        step: readonly [number, number],
        radius: number,
        also: Target | null
      ) => {
        bind(0, from.texture, spread.at('uSource'));
        bind(1, (also ?? from).texture, spread.at('uAlso'));
        gl.uniform1i(spread.at('uHasAlso'), also ? 1 : 0);
        gl.uniform2i(spread.at('uStep'), step[0], step[1]);
        gl.uniform1i(spread.at('uRadius'), radius);
        gl.uniform1f(spread.at('uLevel'), 0.5);
        full(to, cssWidth, cssHeight);
      };
      pass(css.ink, css.marks, [1, 0], cell, null);
      pass(css.ink, css.spread, [1, 0], 1, null);
      pass(css.spread, css.core, [0, 1], 1, css.marks);

      // dots: each centre of the lattice, cut when a pixel it can print is in the core
      gl.useProgram(dots.program);
      bind(0, css.core.texture, dots.at('uCore'));
      bind(1, tile, dots.at('uTile'));
      gl.uniform2i(dots.at('uFrameSize'), cssWidth, cssHeight);
      gl.uniform2i(dots.at('uAnchor'), anchor[0], anchor[1]);
      gl.uniform1i(dots.at('uCell'), cell);
      gl.uniform1i(dots.at('uReach'), shown.reach);
      full(css.dots, css.dots.width, css.dots.height);

      // print: onto the canvas
      gl.useProgram(print.program);
      bind(0, composite.texture, print.at('uComposite'));
      bind(1, css.core.texture, print.at('uCore'));
      bind(2, css.dots.texture, print.at('uDots'));
      bind(3, tile, print.at('uTile'));
      bind(4, linear, print.at('uLinear'));
      const [newest, older] = shown.textures;
      bind(5, textures[newest?.slot ?? 0], print.at('uTexture0'));
      bind(6, textures[older?.slot ?? 1], print.at('uTexture1'));
      gl.uniform1i(print.at('uTextures'), shown.textures.length);
      const rect = (r: Rect | undefined) => (r ? [r.x, r.y, r.width, r.height] : [0, 0, 1, 1]);
      gl.uniform4fv(print.at('uRect0'), rect(newest?.rect));
      gl.uniform4fv(print.at('uRect1'), rect(older?.rect));
      gl.uniform1f(print.at('uMix'), shown.mix);
      gl.uniform3f(print.at('uLuminance'), ...LUMINANCE_ROW);
      gl.uniform2i(print.at('uDeviceSize'), canvas.width, canvas.height);
      gl.uniform2i(print.at('uCssSize'), cssWidth, cssHeight);
      gl.uniform1f(print.at('uCssPerDevice'), 1 / devicePerCss);
      gl.uniform2f(print.at('uScroll'), scroll.x, scroll.y);
      gl.uniform2f(print.at('uViewport'), viewport.width, viewport.height);
      gl.uniform2i(print.at('uAnchor'), anchor[0], anchor[1]);
      gl.uniform1i(print.at('uCell'), cell);
      gl.uniform1f(print.at('uRest'), 1 - shown.keepLuma);
      gl.uniform3f(print.at('uInk'), ...shown.ink);
      gl.uniform3f(print.at('uPaper'), ...shown.paper);
      full(null, canvas.width, canvas.height);
    },
    texture(slot, source) {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, textures[slot]);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    },
    sample(width) {
      if (!composite) return Promise.resolve(null);
      const height = Math.max(1, Math.round((width * composite.height) / composite.width));
      const small = target(gl.RGBA8, gl.RGBA, width, height);
      // Rows top first: the blit flips them.
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, composite.framebuffer);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, small.framebuffer);
      gl.blitFramebuffer(
        0,
        0,
        composite.width,
        composite.height,
        0,
        height,
        width,
        0,
        gl.COLOR_BUFFER_BIT,
        gl.LINEAR
      );
      // Read into a buffer and fenced: the bytes are taken once the GPU is past them, never waited on.
      const bytes = width * height * 4;
      const buffer = gl.createBuffer();
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buffer);
      gl.bufferData(gl.PIXEL_PACK_BUFFER, bytes, gl.STREAM_READ);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, small.framebuffer);
      gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, 0);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      return new Promise((resolve) => {
        const done = (rgba: Uint8Array | null) => {
          if (fence) gl.deleteSync(fence);
          gl.deleteBuffer(buffer);
          drop(small);
          resolve(rgba ? { rgba, width, height } : null);
        };
        const poll = () => {
          const status = fence ? gl.clientWaitSync(fence, 0, 0) : gl.WAIT_FAILED;
          if (status === gl.TIMEOUT_EXPIRED) {
            requestAnimationFrame(poll);
            return;
          }
          if (status === gl.WAIT_FAILED) {
            done(null);
            return;
          }
          const rgba = new Uint8Array(bytes);
          gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buffer);
          gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, rgba);
          gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
          for (let i = 3; i < rgba.length; i += 4) rgba[i] = 255;
          done(rgba);
        };
        requestAnimationFrame(poll);
      });
    },
  };
}
