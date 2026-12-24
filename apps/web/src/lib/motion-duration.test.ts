import { describe, expect, it } from 'vitest';
import { resolver } from '@sync/design-tokens/uxy.mjs';
import { MOTION_DURATION, parseDuration, type MotionDurationToken } from './motion-duration';

describe('parseDuration', () => {
  it('reads milliseconds and seconds', () => {
    expect(parseDuration('240ms')).toBe(240);
    expect(parseDuration(' 0.72s ')).toBe(720);
  });

  it('reads the reduced set as no motion', () => {
    expect(parseDuration('0ms')).toBe(0);
    expect(parseDuration('0s')).toBe(0);
  });

  it('reads an unresolved or unreadable token as no motion', () => {
    expect(parseDuration('')).toBe(0);
    expect(parseDuration('var(--x)')).toBe(0);
    expect(parseDuration('-5ms')).toBe(0);
  });
});

describe('MOTION_DURATION', () => {
  type Tokens = ReturnType<typeof resolver.apply>;
  /** A token's custom property as its id in the set: `--uxy-motion-duration-loop` is `motion.duration.loop`. */
  const idOf = (name: MotionDurationToken) =>
    name.replace(/^--uxy-/, '').replaceAll('-', '.') as keyof Tokens;
  const msOf = (tokens: Tokens, name: MotionDurationToken): unknown => {
    const value = tokens[idOf(name)].$value;
    return typeof value === 'object' && value !== null && 'value' in value ? value.value : null;
  };
  const full = resolver.apply({ theme: 'light', motion: 'full' });
  const reduced = resolver.apply({ theme: 'light', motion: 'reduced' });

  it('names only durations the product defines, so script never reads an unset token as 0', () => {
    for (const name of Object.values(MOTION_DURATION)) {
      expect(msOf(full, name), name).toEqual(expect.any(Number));
      expect(msOf(full, name), name).toBeGreaterThan(0);
    }
  });

  it('names only durations the reduced set stills, so script motion stops with CSS motion', () => {
    for (const name of Object.values(MOTION_DURATION)) {
      expect(msOf(reduced, name), name).toBe(0);
    }
  });
});
