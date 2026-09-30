import { describe, expect, it } from 'vitest';
import { driftNext, drifting, loopPeriodS, successorFadeMs } from './drift';
import type { PlannedFrame } from './frames';

const frame = (key: string): PlannedFrame => ({
  key,
  section: key,
  space: 'document',
  column: 0,
  row: 0,
  surface: 'paper',
  rect: { x: 0, y: 0, width: 1536, height: 768 },
  paint: { width: 1536, height: 768 },
  clip: { top: 0, bottom: 768 },
  hard: false,
});
const [a, b, c] = [frame('a'), frame('b'), frame('c')];
const STEP = 1 / 24;

describe('the drift gate', () => {
  it('runs only on a look that prints no separation, on a visible page, with motion not reduced', () => {
    expect(drifting({ look: 'press', visible: true, reducedMotion: false })).toBe(true);
    expect(drifting({ look: 'plain', visible: true, reducedMotion: false })).toBe(false);
    // Riso's live diffusion is its texture stream (§13.2a).
    expect(drifting({ look: 'riso', visible: true, reducedMotion: false })).toBe(false);
    expect(drifting({ look: 'press', visible: false, reducedMotion: false })).toBe(false);
    expect(drifting({ look: 'press', visible: true, reducedMotion: true })).toBe(false);
  });
});

describe('the drift schedule', () => {
  it('orders a visible frame behind the phase, nearest the centre first, at the phase', () => {
    const at = new Map([
      ['a', STEP],
      ['b', 0],
      ['c', 0],
    ]);
    expect(driftNext([a, b, c], (key) => at.get(key), STEP, STEP)).toEqual({
      frame: b,
      phase: STEP,
    });
  });

  it('steps the phase on once every visible frame has reached it, and orders the nearest', () => {
    const at = new Map([
      ['a', STEP],
      ['b', STEP],
    ]);
    expect(driftNext([a, b], (key) => at.get(key), STEP, STEP)).toEqual({
      frame: a,
      phase: 2 * STEP,
    });
  });

  it('leaves a frame not held to the wanted order, and orders nothing with none held', () => {
    const at = new Map([['b', 0]]);
    expect(driftNext([a, b], (key) => at.get(key), STEP, STEP)).toEqual({ frame: b, phase: STEP });
    expect(driftNext([a], (key) => at.get(key), STEP, STEP)).toBeNull();
    expect(driftNext([], () => undefined, STEP, STEP)).toBeNull();
  });
});

describe("a successor's fade", () => {
  it("lasts the frame's own repaint interval, never under a keyframe's crossfade", () => {
    expect(successorFadeMs(1000, 3400, 220)).toBe(2400);
    expect(successorFadeMs(1000, 1100, 220)).toBe(220);
  });

  it('turns the loop in the step count of repaints', () => {
    expect(loopPeriodS(1 / 24, 2200)).toBeCloseTo(52.8);
  });
});
