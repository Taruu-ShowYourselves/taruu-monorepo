/**
 * Layout motion (spec §14.5): the canvas and the DOM labels move together, on
 * one curve and one duration, and only when motion means something - the same
 * place, seen the same way, changing. A resize, a new scope or a change of
 * direction is a new view, and snaps.
 */

import { MOTION } from './params';
import type { PositionedCluster, SceneLayout } from './domain';

type Points = readonly [number, number, number, number];

/** A CSS cubic-bezier timing function, as a function of progress in [0, 1]. */
export function cubicBezier([x1, y1, x2, y2]: Points): (t: number) => number {
  const sample = (a: number, b: number, s: number) =>
    3 * a * s * (1 - s) ** 2 + 3 * b * s ** 2 * (1 - s) + s ** 3;
  const slope = (a: number, b: number, s: number) =>
    3 * a * (1 - s) ** 2 + 6 * (b - a) * s * (1 - s) + 3 * (1 - b) * s ** 2;
  return (t) => {
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    // Solve x(s) = t for the curve parameter: Newton, bisection as a fallback.
    let s = t;
    for (let i = 0; i < 8; i += 1) {
      const error = sample(x1, x2, s) - t;
      if (Math.abs(error) < 1e-6) return sample(y1, y2, s);
      const d = slope(x1, x2, s);
      if (Math.abs(d) < 1e-6) break;
      s -= error / d;
    }
    let lo = 0;
    let hi = 1;
    s = t;
    for (let i = 0; i < 30; i += 1) {
      const x = sample(x1, x2, s);
      if (Math.abs(x - t) < 1e-6) break;
      if (x < t) lo = s;
      else hi = s;
      s = (lo + hi) / 2;
    }
    return sample(y1, y2, s);
  };
}

export const ease = cubicBezier(MOTION.easingPoints);

/** The same curve for CSS. */
export const easingCss = `cubic-bezier(${MOTION.easingPoints.join(', ')})`;

/**
 * Whether a new layout should be reached by moving there. Only a change inside
 * the same view moves: same scope, same viewport, same direction, neither end
 * the grid fallback, and the reader has not asked for reduced motion.
 */
export function shouldAnimate(
  previous: { readonly scopeId: string; readonly layout: SceneLayout } | undefined,
  next: { readonly scopeId: string; readonly layout: SceneLayout },
  reducedMotion: boolean
): boolean {
  if (reducedMotion || !previous) return false;
  const a = previous.layout;
  const b = next.layout;
  return (
    previous.scopeId === next.scopeId &&
    a.viewport.width === b.viewport.width &&
    a.viewport.height === b.viewport.height &&
    a.direction === b.direction &&
    !a.fallback &&
    !b.fallback
  );
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/**
 * The layout part of the way from `from` to `to`, at eased progress `t`.
 * Regions are matched by key; one that is new appears at its destination and
 * one that has gone is gone - `to` decides what exists.
 */
export function interpolateLayout(from: SceneLayout, to: SceneLayout, t: number): SceneLayout {
  if (t >= 1) return to;
  const before = new Map(from.clusters.map((c) => [c.key, c]));
  const clusters = to.clusters.map((target): PositionedCluster => {
    const origin = before.get(target.key);
    if (!origin) return target;
    return {
      ...target,
      x: mix(origin.x, target.x, t),
      y: mix(origin.y, target.y, t),
      radius: mix(origin.radius, target.radius, t),
      bounds: {
        left: mix(origin.bounds.left, target.bounds.left, t),
        top: mix(origin.bounds.top, target.bounds.top, t),
        right: mix(origin.bounds.right, target.bounds.right, t),
        bottom: mix(origin.bounds.bottom, target.bounds.bottom, t),
      },
    };
  });
  return { ...to, clusters };
}
