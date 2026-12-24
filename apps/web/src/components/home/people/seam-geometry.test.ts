import { describe, expect, it } from 'vitest';
import {
  openingOf,
  SEAM_SAMPLES,
  seamKeyframes,
  seamLineAt,
  seamOutline,
  seamRange,
  type SeamBox,
} from './seam-geometry';

const DESK: SeamBox = { width: 1440, strip: 160, corner: 72 };
const PHONE: SeamBox = { width: 390, strip: 160, corner: 72 };

/** The outline's points, per sub-path. */
const halvesOf = (outline: string): [number, number][][] =>
  outline
    .split('Z')
    .filter(Boolean)
    .map((part) =>
      part
        .replace(/^M/, '')
        .split('L')
        .map((pair) => pair.split(' ').map(Number) as [number, number])
    );

/** The shoelace area of a closed run of points. */
const areaOf = (points: readonly [number, number][]): number =>
  Math.abs(
    points.reduce((sum, [x, y], i) => {
      const [nx, ny] = points[(i + 1) % points.length] ?? [x, y];
      return sum + x * ny - nx * y;
    }, 0) / 2
  );

describe('the seam’s outline', () => {
  it('keeps one structure at every progress, so the browser interpolates between frames', () => {
    for (const box of [DESK, PHONE]) {
      const shapes = Array.from({ length: 11 }, (_, k) =>
        halvesOf(seamOutline(k / 10, box)).map((half) => half.length)
      );
      for (const shape of shapes)
        expect(shape).toEqual([2 * SEAM_SAMPLES.points, 2 * SEAM_SAMPLES.points]);
    }
  });

  it('is open across the whole strip at the start, the corners reaching past it', () => {
    const [left] = halvesOf(seamOutline(0, DESK));
    const centre = DESK.corner + DESK.strip / 2;
    expect(left?.[0]).toEqual([0, 0]);
    const middle = left?.find(([x]) => x === DESK.width / 2);
    expect(middle?.[1]).toBeCloseTo(centre - DESK.strip / 2, 1);
  });

  it('meets in the middle as it closes, then holds only the sides', () => {
    const { open } = openingOf(0.7, DESK);
    expect(open(DESK.width / 2)).toBeLessThanOrEqual(0);
    expect(open(0)).toBeGreaterThan(0);
  });

  it('is closed at the end: nothing left to draw', () => {
    const halves = halvesOf(seamOutline(1, DESK));
    for (const half of halves) expect(areaOf(half)).toBeLessThan(0.5);
  });

  it('closes steadily: the drawn area never grows', () => {
    const areas = Array.from({ length: 21 }, (_, k) =>
      halvesOf(seamOutline(k / 20, PHONE)).reduce((sum, half) => sum + areaOf(half), 0)
    );
    areas.slice(1).forEach((area, k) => expect(area).toBeLessThanOrEqual((areas[k] ?? 0) + 1));
  });

  it('is its own mirror', () => {
    const [left, right] = halvesOf(seamOutline(0.5, DESK));
    const mirrored = (right ?? []).map(([x, y]) => [+(DESK.width - x).toFixed(1), y]);
    expect(new Set(mirrored.map(String))).toEqual(new Set((left ?? []).map(String)));
  });
});

describe('the seam’s line', () => {
  it('is clear while the strip is open and gone once it has closed', () => {
    expect(seamLineAt(0)).toEqual({ opacity: 1, blurEm: 0 });
    expect(seamLineAt(1).opacity).toBe(0);
  });
});

describe('the seam’s keyframes', () => {
  it('names a frame per step for the strip and for its line', () => {
    const css = seamKeyframes('people-seam-r1', DESK, 4);
    expect(css.startsWith('@keyframes people-seam-r1{0%{clip-path:path(')).toBe(true);
    expect(css).toContain('@keyframes people-seam-r1-line{0%{opacity:1.000;filter:blur(0.000em)}');
    expect(css.match(/clip-path/g)).toHaveLength(5);
    expect(css).toContain('100%{clip-path');
  });
});

describe('seamRange', () => {
  it("plays from the seam's top at the board's three quarters to its third, on a cover timeline", () => {
    expect(seamRange()).toBe('cover 26vh cover 68vh');
    expect(seamRange({ opensUntil: 1, closedBy: 0 })).toBe('cover 0vh cover 100vh');
  });
});
