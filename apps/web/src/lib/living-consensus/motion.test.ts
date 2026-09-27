import { describe, expect, it } from 'vitest';
import { cubicBezier, ease, interpolateLayout, shouldAnimate } from './motion';
import type { PositionedCluster, SceneLayout } from './domain';

const region = (
  key: PositionedCluster['key'],
  x: number,
  y: number,
  r = 40
): PositionedCluster => ({
  key,
  x,
  y,
  radius: r,
  anchor: 0,
  bounds: { left: x - r, top: y - r, right: x + r, bottom: y + r },
});

const layoutOf = (clusters: PositionedCluster[], width = 1280): SceneLayout => ({
  viewport: { width, height: 720 },
  direction: 'rtl',
  clusters,
  fallback: false,
});

describe('cubicBezier', () => {
  it('is the identity for the linear curve', () => {
    const linear = cubicBezier([0, 0, 1, 1]);
    for (const t of [0, 0.1, 0.5, 0.9, 1]) expect(linear(t)).toBeCloseTo(t, 5);
  });

  it('matches known values of CSS ease (0.25, 0.1, 0.25, 1)', () => {
    const cssEase = cubicBezier([0.25, 0.1, 0.25, 1]);
    expect(cssEase(0.5)).toBeCloseTo(0.8024, 3);
    expect(cssEase(0.25)).toBeCloseTo(0.4085, 3);
  });

  it('is monotonic and pinned at the ends for the field curve', () => {
    let last = 0;
    for (let i = 0; i <= 100; i += 1) {
      const v = ease(i / 100);
      expect(v).toBeGreaterThanOrEqual(last - 1e-9);
      last = v;
    }
    expect(ease(0)).toBe(0);
    expect(ease(1)).toBe(1);
  });
});

describe('shouldAnimate', () => {
  const at = (layout: SceneLayout, scopeId = 'רעננה') => ({ scopeId, layout });
  const base = layoutOf([region('safety', 100, 100)]);

  it('moves a change inside the same view', () => {
    expect(shouldAnimate(at(base), at(layoutOf([region('safety', 110, 100)])), false)).toBe(true);
  });

  it('snaps a first paint, a new scope, a resize, a fallback or reduced motion', () => {
    expect(shouldAnimate(undefined, at(base), false)).toBe(false);
    expect(shouldAnimate(at(base), at(base, 'בת ים'), false)).toBe(false);
    expect(shouldAnimate(at(base), at(layoutOf(base.clusters.slice(), 1440)), false)).toBe(false);
    expect(shouldAnimate(at(base), at({ ...base, fallback: true }), false)).toBe(false);
    expect(shouldAnimate(at(base), at(base), true)).toBe(false);
  });
});

describe('interpolateLayout', () => {
  const from = layoutOf([region('safety', 100, 100), region('traffic', 300, 300)]);
  const to = layoutOf([region('safety', 200, 100, 60), region('budget', 500, 500)]);

  it('starts at the origin and ends exactly at the destination', () => {
    expect(interpolateLayout(from, to, 0).clusters[0].x).toBe(100);
    expect(interpolateLayout(from, to, 1)).toBe(to);
  });

  it('moves matched regions part of the way, bounds with them', () => {
    const half = interpolateLayout(from, to, 0.5).clusters.find((c) => c.key === 'safety')!;
    expect(half.x).toBe(150);
    expect(half.radius).toBe(50);
    expect(half.bounds.left).toBe(100);
  });

  it('lets the destination decide what exists', () => {
    const mid = interpolateLayout(from, to, 0.5);
    expect(mid.clusters.map((c) => c.key)).toEqual(['safety', 'budget']);
    expect(mid.clusters[1]).toEqual(to.clusters[1]);
  });
});
