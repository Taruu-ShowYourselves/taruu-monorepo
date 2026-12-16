import { describe, expect, it } from 'vitest';
import { SPEED_WINDOW_MS, speedOf, stepsOfDrag, type DragFrame } from './drag';

const FRAME: DragFrame = { thresholdPx: 48, pitchPx: 200, throwMs: 320, count: 12 };

describe('speedOf', () => {
  it('reads the newest stretch of samples, not the whole drag', () => {
    const slowThenFast = [
      { x: 0, t: 0 },
      { x: 10, t: 400 },
      { x: 10, t: 500 },
      { x: 110, t: 500 + SPEED_WINDOW_MS },
    ];
    expect(speedOf(slowThenFast)).toBeCloseTo(1);
  });

  it('is still for one sample or none', () => {
    expect(speedOf([])).toBe(0);
    expect(speedOf([{ x: 5, t: 9 }])).toBe(0);
  });
});

describe('stepsOfDrag', () => {
  it('ignores travel under the threshold: a press is not a move', () => {
    expect(stepsOfDrag(40, 5, FRAME)).toBe(0);
    expect(stepsOfDrag(-47, -5, FRAME)).toBe(0);
  });

  it('moves at least one ballot once past the threshold, the way it was pulled', () => {
    expect(stepsOfDrag(60, 0, FRAME)).toBe(1);
    expect(stepsOfDrag(-60, 0, FRAME)).toBe(-1);
  });

  it('carries as many ballots as the travel covers', () => {
    expect(stepsOfDrag(600, 0, FRAME)).toBe(3);
    expect(stepsOfDrag(-410, 0, FRAME)).toBe(-2);
  });

  it('throws further on a fast release', () => {
    const slow = stepsOfDrag(200, 0, FRAME);
    const fast = stepsOfDrag(200, 2.5, FRAME);
    expect(fast).toBeGreaterThan(slow);
    expect(fast).toBe(5);
  });

  it('carries at most half way round the ring, so a fling keeps its direction', () => {
    expect(stepsOfDrag(50_000, 50, FRAME)).toBe(5);
    expect(stepsOfDrag(-50_000, -50, FRAME)).toBe(-5);
    expect(stepsOfDrag(50_000, 50, { ...FRAME, count: 2 })).toBe(1);
    expect(stepsOfDrag(50_000, 50, { ...FRAME, count: 1 })).toBe(0);
  });
});
