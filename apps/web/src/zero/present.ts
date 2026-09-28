/**
 * The zero-DOM presenter (docs/ZERO_DOM.md §6): one WebGL2 canvas that shows
 * model keyframes and nothing else. Every presented pixel is a keyframe sampled
 * through its model-to-display scale - still, sliding against another keyframe,
 * crossfading into a newer one of the same screen, or lifted inside one
 * element's box by a displacement that tapers to zero at the box's edge. No
 * colour is computed and nothing but keyframes is uploaded.
 */

export interface Keyframe {
  readonly texture: WebGLTexture;
  /** The viewport's share of the frame, per axis: display [0,1] -> texture uv. */
  readonly extent: readonly [number, number];
}

/** A box in display units, [0,1] both axes, y down. */
export interface Lift {
  readonly box: readonly [number, number, number, number];
  /** Magnification at the box's centre: positive lifts, negative presses in. */
  readonly amount: number;
}

export type Scene =
  | { readonly kind: 'blank' }
  | { readonly kind: 'still'; readonly frame: Keyframe; readonly lift: Lift | null }
  | {
      readonly kind: 'slide';
      readonly from: Keyframe;
      readonly to: Keyframe;
      /** 0..1, eased by the caller. */
      readonly progress: number;
      /** +1 steps forward (content rises), -1 back. */
      readonly direction: 1 | -1;
    }
  | {
      readonly kind: 'fade';
      readonly from: Keyframe;
      readonly to: Keyframe;
      readonly progress: number;
    };

export interface Presenter {
  upload(bitmap: ImageBitmap, extent: readonly [number, number]): Keyframe;
  release(frame: Keyframe): void;
  resize(width: number, height: number): void;
  draw(scene: Scene): void;
}

const VERTEX = `#version 300 es
out vec2 display;
void main() {
  vec2 corner = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  display = vec2(corner.x, 1.0 - corner.y);
  gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0);
}`;

const FRAGMENT = `#version 300 es
precision highp float;
in vec2 display;
uniform sampler2D fromFrame;
uniform sampler2D toFrame;
uniform vec2 fromExtent;
uniform vec2 toExtent;
uniform int mode;          // 0 still, 1 slide, 2 fade
uniform float progress;
uniform float direction;
uniform vec4 liftBox;
uniform float liftAmount;
out vec4 colour;

vec2 lifted(vec2 p) {
  if (liftAmount == 0.0 || p.x < liftBox.x || p.y < liftBox.y || p.x > liftBox.z || p.y > liftBox.w) return p;
  vec2 centre = (liftBox.xy + liftBox.zw) * 0.5;
  vec2 extentHalf = (liftBox.zw - liftBox.xy) * 0.5;
  vec2 q = abs(p - centre) / extentHalf;
  float taper = smoothstep(0.0, 0.35, 1.0 - max(q.x, q.y));
  return centre + (p - centre) / (1.0 + liftAmount * taper);
}

void main() {
  if (mode == 1) {
    float y = display.y + progress * direction;
    colour = (y >= 0.0 && y <= 1.0)
      ? texture(fromFrame, vec2(display.x, y) * fromExtent)
      : texture(toFrame, vec2(display.x, y - direction) * toExtent);
  } else if (mode == 2) {
    colour = mix(texture(fromFrame, display * fromExtent), texture(toFrame, display * toExtent), progress);
  } else {
    colour = texture(fromFrame, lifted(display) * fromExtent);
  }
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
    fromFrame: at('fromFrame'),
    toFrame: at('toFrame'),
    fromExtent: at('fromExtent'),
    toExtent: at('toExtent'),
    mode: at('mode'),
    progress: at('progress'),
    direction: at('direction'),
    liftBox: at('liftBox'),
    liftAmount: at('liftAmount'),
  };
  gl.uniform1i(u.fromFrame, 0);
  gl.uniform1i(u.toFrame, 1);

  const bind = (unit: number, frame: Keyframe, extent: WebGLUniformLocation | null) => {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, frame.texture);
    gl.uniform2f(extent, frame.extent[0], frame.extent[1]);
  };

  return {
    upload(bitmap, extent) {
      const texture = gl.createTexture();
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bitmap);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return { texture, extent };
    },
    release(frame) {
      gl.deleteTexture(frame.texture);
    },
    resize(width, height) {
      canvas.width = width;
      canvas.height = height;
      gl.viewport(0, 0, width, height);
    },
    draw(scene) {
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      if (scene.kind === 'blank') return;
      if (scene.kind === 'still') {
        bind(0, scene.frame, u.fromExtent);
        gl.uniform1i(u.mode, 0);
        const lift = scene.lift;
        gl.uniform4f(u.liftBox, ...(lift?.box ?? [0, 0, 0, 0]));
        gl.uniform1f(u.liftAmount, lift?.amount ?? 0);
      } else {
        bind(0, scene.from, u.fromExtent);
        bind(1, scene.to, u.toExtent);
        gl.uniform1i(u.mode, scene.kind === 'slide' ? 1 : 2);
        gl.uniform1f(u.progress, scene.progress);
        gl.uniform1f(u.direction, scene.kind === 'slide' ? scene.direction : 0);
        gl.uniform1f(u.liftAmount, 0);
      }
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  };
}
