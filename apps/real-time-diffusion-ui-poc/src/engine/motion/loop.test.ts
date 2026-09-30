import { describe, expect, it } from 'vitest';
import { cubicBezier, linear, steps } from './easing';
import { loopAt, type Loop } from './loop';

const EASE_OUT = cubicBezier([0, 0, 0.58, 1]);

/** `thesis-metric-pulse`: 2.8 s ease-out; 0% a ring at spread 0 and 0.26, 70% and 100% at 12 px and none. */
const pulse: Loop<'spread' | 'alpha'> = {
  ms: 2800,
  delayMs: 260,
  ease: EASE_OUT,
  alternate: false,
  base: { spread: 0, alpha: 0 },
  frames: [
    { at: 0, values: { spread: 0, alpha: 0.26 } },
    { at: 0.7, values: { spread: 12, alpha: 0 } },
    { at: 1, values: { spread: 12, alpha: 0 } },
  ],
};

describe('loops', () => {
  it('shows the base through the delay, then eases each interval between keyframes', () => {
    expect(loopAt(pulse, 0)).toEqual({ spread: 0, alpha: 0 });
    expect(loopAt(pulse, 259)).toEqual({ spread: 0, alpha: 0 });
    expect(loopAt(pulse, 260)).toEqual({ spread: 0, alpha: 0.26 });
    const half = loopAt(pulse, 260 + 0.35 * 2800);
    expect(half.spread).toBeCloseTo(12 * EASE_OUT(0.5), 6);
    expect(half.alpha).toBeCloseTo(0.26 * (1 - EASE_OUT(0.5)), 6);
    expect(loopAt(pulse, 260 + 0.85 * 2800)).toEqual({ spread: 12, alpha: 0 });
  });

  it('plays for ever, each pass from its start', () => {
    for (const pass of [1, 7, 400]) {
      const at = loopAt(pulse, 260 + pass * 2800 + 0.35 * 2800);
      expect(at.spread).toBeCloseTo(loopAt(pulse, 260 + 0.35 * 2800).spread, 6);
    }
  });

  it('fills an offset the rule leaves out with the base, as `50% { opacity: 0 }` does', () => {
    // `blink`: 1.1 s steps(2, jump-none): on a quarter, off half, on a quarter.
    const blink: Loop<'opacity'> = {
      ms: 1100,
      delayMs: 0,
      ease: steps(2, 'none'),
      alternate: false,
      base: { opacity: 1 },
      frames: [{ at: 0.5, values: { opacity: 0 } }],
    };
    const at = (share: number) => loopAt(blink, share * 1100).opacity;
    expect([0.1, 0.24].map(at)).toEqual([1, 1]);
    expect([0.26, 0.5, 0.74].map(at)).toEqual([0, 0, 0]);
    expect([0.76, 0.99].map(at)).toEqual([1, 1]);
  });

  it('retraces every other pass under `alternate`, its ease with it', () => {
    // `ledger-bar-breathe`: 2.9 s, scaleY 1 to 1.14, alternate.
    const breathe: Loop<'scaleY'> = {
      ms: 2900,
      delayMs: 450,
      ease: linear,
      alternate: true,
      base: { scaleY: 1 },
      frames: [
        { at: 0, values: { scaleY: 1 } },
        { at: 1, values: { scaleY: 1.14 } },
      ],
    };
    expect(loopAt(breathe, 450 + 2900 * 0.25).scaleY).toBeCloseTo(1.035, 6);
    expect(loopAt(breathe, 450 + 2900 * 1.25).scaleY).toBeCloseTo(1.105, 6);
    expect(loopAt(breathe, 450 + 2900 * 2.25).scaleY).toBeCloseTo(1.035, 6);
  });
});
