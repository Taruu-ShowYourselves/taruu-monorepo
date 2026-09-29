/**
 * A CSS cubic Bézier timing function (docs/REAL_TIME_DIFFUSION_UI.md §13.6):
 * the site's transitions restated as a curve the presenter can sample, so a
 * keyframe slides on the site's own ease. Pure.
 */

export type Bezier = readonly [number, number, number, number];

/** Newton steps to invert the curve's x for a t: enough for a pixel at any frame rate. */
const NEWTON_STEPS = 8;

const axis = (a: number, b: number, t: number): number =>
  ((1 - 3 * b + 3 * a) * t + (3 * b - 6 * a)) * t * t + 3 * a * t;

const slope = (a: number, b: number, t: number): number =>
  3 * (1 - 3 * b + 3 * a) * t * t + 2 * (3 * b - 6 * a) * t + 3 * a;

/** The curve's y at a progress x in [0, 1]: `cubic-bezier(x1, y1, x2, y2)`. */
export const cubicBezier =
  ([x1, y1, x2, y2]: Bezier) =>
  (x: number): number => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let t = x;
    for (let step = 0; step < NEWTON_STEPS; step += 1) {
      const dx = slope(x1, x2, t);
      if (dx === 0) break;
      t -= (axis(x1, x2, t) - x) / dx;
    }
    return axis(y1, y2, Math.max(0, Math.min(1, t)));
  };
