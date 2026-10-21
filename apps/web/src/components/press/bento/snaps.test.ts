import { describe, expect, it } from 'vitest';
import { nearestSnap } from './snaps';

describe('the nearest snap', () => {
  it('finds the snap nearest the painted progress', () => {
    expect(nearestSnap([0, 0.25, 0.5, 0.75, 1], 0.3, false)).toBe(1);
    expect(nearestSnap([0, 0.25, 0.5, 0.75, 1], 0.9, false)).toBe(4);
  });

  it('measures the short way round a loop', () => {
    expect(nearestSnap([0, 0.3, 0.6], 0.95, true)).toBe(0);
    expect(nearestSnap([0, 0.3, 0.6], 0.95, false)).toBe(2);
  });

  it('falls back to the first snap on an empty track', () => {
    expect(nearestSnap([], 0.4, false)).toBe(0);
  });
});
