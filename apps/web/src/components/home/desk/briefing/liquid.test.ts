import { describe, expect, it } from 'vitest';
import {
  CORNER,
  STRIP,
  STRIP_BOX,
  SEAM_LANDING,
  cornerAt,
  dripOf,
  edgesOf,
  gapOf,
  lookAt,
  openSpans,
  pinAt,
  progressOf,
  REST_INK,
  inkPath,
  spreadOf,
  scrollToSeam,
  seamProgressOf,
  seamShapeOf,
  smooth,
  surfacePath,
} from './liquid';

const WIDTH = 1440;
const DRIP = { x: WIDTH / 2, w: 600 };
const holes = (path: string) => path.split('M').length - 2; // the frame, then one M per hole

describe('the merge closes the strip as the progress runs', () => {
  it('stands apart at rest and closes once merged, later with a drop', () => {
    expect(gapOf(0, false)).toBe(STRIP);
    expect(gapOf(0, true)).toBe(STRIP);
    expect(gapOf(1, false)).toBe(0);
    expect(gapOf(1, true)).toBe(0);
    // A drop first runs down: the panels have not moved by the time a plain strip is a third closed.
    expect(gapOf(0.35, true)).toBe(STRIP);
    expect(gapOf(0.35, false)).toBeLessThan(STRIP);
  });

  it('rounds the panels at the strip’s two ends only', () => {
    expect(cornerAt(0, WIDTH, CORNER)).toBe(CORNER);
    expect(cornerAt(WIDTH / 2, WIDTH, CORNER)).toBe(0);
    expect(cornerAt(WIDTH, WIDTH, CORNER)).toBe(CORNER);
  });

  it('is one hole across the whole width at rest, and the frame alone once merged', () => {
    const rest = surfacePath(0, WIDTH);
    expect(holes(rest)).toBe(1);
    expect(REST_INK).toBe(inkPath(0, WIDTH));
    // The ink alone is the surface's holes: the surface less its frame.
    expect(surfacePath(0.6, WIDTH, DRIP).endsWith(inkPath(0.6, WIDTH, DRIP))).toBe(true);
    expect(inkPath(1, WIDTH, DRIP)).toBe('');
    expect(holes(surfacePath(1, WIDTH, DRIP))).toBe(0);
  });

  it('lets the drop leave from under the card and reach the briefing, splitting the strip in two', () => {
    const early = edgesOf(0.2, WIDTH, DRIP);
    // Early on the drop hangs lowest under the card, and the strip is still open everywhere.
    expect(early.top(DRIP.x)).toBeGreaterThan(early.top(DRIP.x + DRIP.w));
    expect(holes(surfacePath(0.2, WIDTH, DRIP))).toBe(1);
    // Past halfway it has touched the briefing under the card: the strip is two holes, one each side.
    const touched = edgesOf(0.6, WIDTH, DRIP);
    expect(touched.bottom(DRIP.x) - touched.top(DRIP.x)).toBeLessThanOrEqual(0);
    expect(holes(surfacePath(0.6, WIDTH, DRIP))).toBe(2);
  });

  it('floods sideways: the open stretch shrinks as the progress goes on', () => {
    const open = (p: number) => {
      const { top, bottom } = edgesOf(p, WIDTH, DRIP);
      return openSpans((x) => bottom(x) - top(x), WIDTH).reduce((sum, [a, b]) => sum + b - a, 0);
    };
    expect(open(0.6)).toBeGreaterThan(open(0.8));
    expect(open(0.8)).toBeGreaterThan(open(0.95));
  });

  it('keeps every point of the surface inside its box and its overhang', () => {
    const numbers = surfacePath(0.5, WIDTH, DRIP)
      .split(/[MHVLZ ]/)
      .filter(Boolean)
      .map(Number);
    expect(numbers.every((n) => Number.isFinite(n))).toBe(true);
    expect(Math.max(...numbers)).toBeLessThanOrEqual(WIDTH + 2);
    expect(Math.min(...numbers)).toBeGreaterThanOrEqual(-2);
    expect(STRIP_BOX).toBe(STRIP + 2 * CORNER);
  });
});

describe('the drop and the progress from the page', () => {
  it('leaves from the card’s middle, in the strip’s units', () => {
    expect(dripOf({ left: 420, width: 600 }, { left: 0, width: 1440 }, 1440)).toEqual({
      x: 720,
      w: 600,
    });
    // At a zoom where the strip draws twice its client width, the drop is in client units.
    expect(dripOf({ left: 400, width: 200 }, { left: 0, width: 1000 }, 500)).toEqual({
      x: 250,
      w: 100,
    });
  });

  it('runs from the seam low in the view to a third of the way down', () => {
    expect(progressOf(900 * 0.74, 900)).toBe(0);
    expect(progressOf(900, 900)).toBe(0);
    expect(progressOf(900 * (0.74 - 0.42), 900)).toBe(1);
    expect(progressOf(900 * (0.74 - 0.21), 900)).toBeCloseTo(0.5);
  });

  it('lands the seam under the top of the view, merged', () => {
    expect(scrollToSeam(500)).toBe(500 - SEAM_LANDING);
    expect(progressOf(SEAM_LANDING, 900)).toBe(1);
  });
});

describe('where each part of the desk stands', () => {
  it('starts with every part at rest', () => {
    expect(lookAt(0, true, false)).toEqual({
      gap: STRIP,
      cue: 1,
      cueGone: false,
      ring: 0,
      rise: 0,
      part: 0,
      nav: 1,
      navGone: false,
      come: 0,
      teaser: 1,
      haze: 0,
    });
  });

  it('ends merged: the cue gone, the card risen, the others parted, the briefing in', () => {
    expect(lookAt(1, true, false)).toEqual({
      gap: 0,
      cue: 0,
      cueGone: true,
      ring: 1,
      rise: 1,
      part: 1,
      nav: 0,
      navGone: true,
      come: 1,
      teaser: 0,
      haze: 1,
    });
  });

  it('lets the cue go as the drop leaves the card, after the ring has filled', () => {
    expect(lookAt(1 / 3, true, false).ring).toBe(1);
    expect(lookAt(0.44, true, false).cue).toBe(1);
    expect(lookAt(0.6, true, false).cue).toBeGreaterThan(0);
    expect(lookAt(0.71, true, false).cueGone).toBe(true);
    // Without a drop it goes at once.
    expect(lookAt(0.41, false, false).cueGone).toBe(true);
  });

  it('holds still where motion is reduced: merged, nothing moves, the briefing stands in whole', () => {
    expect(lookAt(0.5, true, true)).toMatchObject({
      gap: 0,
      rise: 0,
      part: 0,
      nav: 1,
      navGone: false,
      come: 1,
      teaser: 0,
      haze: 0,
    });
    expect(pinAt(0, 3, true)).toBe(1);
    // The cue is a control: it is there until the briefing is reached, then goes.
    expect(lookAt(0, true, true).cueGone).toBe(false);
    expect(lookAt(1, true, true).cueGone).toBe(true);
  });

  it('parts the other cards by the board’s spread, whatever the card’s width', () => {
    expect(spreadOf(1, 600) * 600).toBe(90);
    expect(spreadOf(0.5, 300) * 300).toBe(45);
    expect(spreadOf(1, 0)).toBe(0);
  });

  it('slides the pinned tabs in one after another', () => {
    expect(pinAt(0.5, 0, false)).toBeGreaterThan(pinAt(0.5, 3, false));
    expect(pinAt(1, 6, false)).toBe(1);
    expect(smooth(0.5, 0, 1)).toBe(0.5);
  });
});

describe('the exit: the entry, reversed', () => {
  const VIEW = 900;
  // Where the exit's seam stands in the view at a scroll progress q of its own.
  const seamAt = (q: number) => VIEW * 0.74 - q * VIEW * 0.42;
  const COLUMN = { x: 620, w: 1100 };

  it('is joined while the briefing’s foot is low in the view, apart once it has risen', () => {
    expect(seamProgressOf(VIEW, VIEW, 'part')).toBe(1);
    expect(seamProgressOf(seamAt(0), VIEW, 'part')).toBe(1);
    expect(seamProgressOf(seamAt(1), VIEW, 'part')).toBe(0);
    expect(seamProgressOf(0, VIEW, 'part')).toBe(0);
    // The same mapping as the entry, mirrored.
    expect(seamProgressOf(seamAt(0.3), VIEW, 'part')).toBeCloseTo(
      1 - seamProgressOf(seamAt(0.3), VIEW, 'merge')
    );
  });

  it('draws the join whole at q = 0, necked in two at q = 0.5, and the strip at rest at q = 1', () => {
    const at = (q: number) =>
      surfacePath(
        seamShapeOf(seamProgressOf(seamAt(q), VIEW, 'part'), 'part', false),
        WIDTH,
        COLUMN
      );
    expect(holes(at(0))).toBe(0);
    expect(holes(at(0.5))).toBe(2);
    expect(at(1)).toBe(surfacePath(0, WIDTH));
    // Necked: under the column's middle the panels still touch, at its sides they have parted.
    const { top, bottom } = edgesOf(0.5, WIDTH, COLUMN);
    expect(bottom(COLUMN.x) - top(COLUMN.x)).toBeLessThanOrEqual(0);
    expect(bottom(WIDTH - CORNER) - top(WIDTH - CORNER)).toBeGreaterThan(0);
    expect(bottom(CORNER) - top(CORNER)).toBeGreaterThan(0);
  });

  it('holds its end where motion is reduced: the exit open at rest, the entry merged', () => {
    expect(seamShapeOf(1, 'part', true)).toBe(0);
    expect(seamShapeOf(0.4, 'part', true)).toBe(0);
    expect(seamShapeOf(0, 'merge', true)).toBe(1);
    expect(surfacePath(seamShapeOf(0.7, 'part', true), WIDTH, COLUMN)).toBe(surfacePath(0, WIDTH));
  });
});
