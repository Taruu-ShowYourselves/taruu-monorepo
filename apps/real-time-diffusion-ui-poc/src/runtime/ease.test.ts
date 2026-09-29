import { describe, expect, it } from 'vitest';
import { cubicBezier } from './ease';

describe('a cubic Bézier ease', () => {
  it('is linear on the diagonal and clamps outside the unit interval', () => {
    const linear = cubicBezier([0, 0, 1, 1]);
    expect(linear(0.25)).toBeCloseTo(0.25, 6);
    expect(linear(-1)).toBe(0);
    expect(linear(2)).toBe(1);
  });

  it('follows the CSS `ease` curve: most of the way by the middle, at rest at the ends', () => {
    const ease = cubicBezier([0.25, 0.1, 0.25, 1]);
    expect(ease(0)).toBe(0);
    expect(ease(1)).toBe(1);
    // The browser's ease at x = 0.5 is 0.8024.
    expect(ease(0.5)).toBeCloseTo(0.8024, 3);
    expect(ease(0.25)).toBeCloseTo(0.4085, 3);
  });
});
