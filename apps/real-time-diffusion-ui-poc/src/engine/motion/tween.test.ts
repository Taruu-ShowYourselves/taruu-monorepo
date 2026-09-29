import { press } from '@sync/design-tokens';
import { describe, expect, it } from 'vitest';
import { RUNTIME } from '../../runtime/limits';
import { MOTION } from '../../tokens/motion';
import { leaving, progress, TRANSITIONS, tween, type Timed } from './index';

const linear: Timed = { ms: 200, ease: 'linear' };
const eased: Timed = { ms: 200, ease: press.motion.ease };

describe('the transitions table', () => {
  it('reads every span and curve off the press tokens and the presenter limits', () => {
    expect(TRANSITIONS.variant.ms).toBe(RUNTIME.present.crossfadeMs);
    expect(TRANSITIONS.keyframe.ms).toBe(RUNTIME.present.crossfadeMs);
    expect(TRANSITIONS.reveal).toEqual({ ms: MOTION.dockRevealMs, ease: MOTION.easeReveal });
    expect(TRANSITIONS.dwell.ms).toBe(press.motion.durationSnapMs);
    expect(TRANSITIONS.snap).toEqual({ ms: press.motion.durationSnapMs, ease: press.motion.ease });
  });
});

describe('progress and tween', () => {
  it('runs a linear transition from 0 to 1 over its span, clamped', () => {
    expect(progress(1000, 900, linear, false)).toBe(0);
    expect(progress(1000, 1050, linear, false)).toBeCloseTo(0.25);
    expect(progress(1000, 1200, linear, false)).toBe(1);
    expect(progress(1000, 1500, linear, false)).toBe(1);
    expect(tween(10, 20, 1000, 1100, linear, false)).toBeCloseTo(15);
  });

  it('samples an eased transition on its curve, monotone between the same endpoints', () => {
    expect(progress(0, 0, eased, false)).toBe(0);
    expect(progress(0, 200, eased, false)).toBe(1);
    const samples = [25, 50, 75, 100, 125, 150, 175].map((t) => progress(0, t, eased, false));
    samples.reduce((last, next) => {
      expect(next).toBeGreaterThan(last);
      return next;
    }, 0);
    // The site's ease-out lands early: past the midpoint of time it is past the midpoint of the way.
    expect(progress(0, 100, eased, false)).toBeGreaterThan(0.5);
  });

  it('snaps under reduced motion and for a transition with no span', () => {
    expect(progress(1000, 1000, linear, true)).toBe(1);
    expect(tween(10, 20, 1000, 1000, linear, true)).toBe(20);
    expect(progress(1000, 1000, { ms: 0, ease: 'linear' }, false)).toBe(1);
  });

  it('leaves as the convex partner of an arrival', () => {
    const until = 1200;
    expect(leaving(until, 900, linear, false)).toBe(1);
    expect(leaving(until, 1150, linear, false)).toBeCloseTo(0.25);
    expect(leaving(until, 1200, linear, false)).toBe(0);
    expect(leaving(until, 1150, linear, false) + progress(1000, 1150, linear, false)).toBeCloseTo(
      1
    );
    expect(leaving(until, 1100, linear, true)).toBe(0);
  });
});
