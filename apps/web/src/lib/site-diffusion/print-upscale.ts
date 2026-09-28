/**
 * The print contract's resampling (docs/SITE_DIFFUSION.md §3a, phase B;
 * the service's `contract.upscale_bilinear`): the model's frame enlarged to
 * the print frame - bilinear on pixel centres, edges held, float32 at every
 * step as numpy computes it, rounded once to 8 bits, half to even. The GPU
 * print's model pass is the same arithmetic.
 */

const f32 = Math.fround;

/** numpy's `rint` (GLSL's `roundEven`): halves to even. */
export const rint = (value: number): number => {
  const floor = Math.floor(value);
  if (value - floor !== 0.5) return Math.round(value);
  return floor % 2 === 0 ? floor : floor + 1;
};

interface Axis {
  readonly first: Int32Array;
  readonly second: Int32Array;
  readonly weight: Float32Array;
}

/** Output pixel p's source position, (p + 1/2) · (source / target) - 1/2, clamped. */
function axisOf(source: number, target: number): Axis {
  const scale = f32(source / target);
  const first = new Int32Array(target);
  const second = new Int32Array(target);
  const weight = new Float32Array(target);
  for (let p = 0; p < target; p += 1) {
    const raw = f32(f32(f32(p + 0.5) * scale) - 0.5);
    const position = Math.min(source - 1, Math.max(0, raw));
    first[p] = Math.floor(position);
    second[p] = Math.min(first[p] + 1, source - 1);
    weight[p] = f32(position - first[p]);
  }
  return { first, second, weight };
}

/** `source` (RGB bytes, `width` × `height`) at `target` size, RGB bytes. */
export function upscaleBilinear(
  source: Uint8Array,
  width: number,
  height: number,
  target: { readonly width: number; readonly height: number }
): Uint8Array {
  const xs = axisOf(width, target.width);
  const ys = axisOf(height, target.height);
  const out = new Uint8Array(target.width * target.height * 3);
  const at = (x: number, y: number, c: number) => source[(y * width + x) * 3 + c];
  for (let y = 0; y < target.height; y += 1) {
    const y0 = ys.first[y];
    const y1 = ys.second[y];
    const fy = ys.weight[y];
    const gy = f32(1 - fy);
    for (let x = 0; x < target.width; x += 1) {
      const x0 = xs.first[x];
      const x1 = xs.second[x];
      const fx = xs.weight[x];
      const gx = f32(1 - fx);
      for (let c = 0; c < 3; c += 1) {
        const top = f32(f32(at(x0, y0, c) * gx) + f32(at(x1, y0, c) * fx));
        const bottom = f32(f32(at(x0, y1, c) * gx) + f32(at(x1, y1, c) * fx));
        const value = f32(f32(top * gy) + f32(bottom * fy));
        out[(y * target.width + x) * 3 + c] = Math.min(255, Math.max(0, rint(value)));
      }
    }
  }
  return out;
}
