import { describe, expect, it } from 'vitest';
import {
  SPEED_WINDOW_MS,
  frameAt,
  framesFor,
  layoutFor,
  ringDistance,
  ringIndex,
  settleAt,
  speedOf,
} from './spotlight';

const GAP = 12;
const WIDE = framesFor(1300, GAP);

describe('framesFor', () => {
  it('takes five slots on a wide row, three on a mid one, slivers on a phone', () => {
    expect(layoutFor(1300).shares).toHaveLength(5);
    expect(layoutFor(900).shares).toHaveLength(3);
    expect(layoutFor(360).shares).toHaveLength(3);
    expect(WIDE.reach).toBe(2);
  });

  it('fills the row exactly: slots and gaps sum to its width', () => {
    const total = WIDE.slots.reduce((sum, slot) => sum + slot.width, 0) + GAP * 4;
    expect(total).toBeCloseTo(1300, 6);
  });

  it('keeps the ballot in the middle at 2.6 shares, neighbours mirrored', () => {
    const [farBack, nearBack, ballot, nearAhead, farAhead] = WIDE.slots;
    expect(ballot?.offset).toBe(0);
    expect((ballot?.width ?? 0) / (nearAhead?.width ?? 1)).toBeCloseTo(2.6, 6);
    expect(nearBack?.offset).toBeCloseTo(-(nearAhead?.offset ?? 0), 6);
    expect(farBack?.offset).toBeCloseTo(-(farAhead?.offset ?? 0), 6);
    expect(WIDE.pitch).toBeCloseTo(nearAhead?.offset ?? 0, 6);
  });
});

describe('frameAt', () => {
  it('stands each whole distance in its slot', () => {
    WIDE.slots.forEach((slot, index) => {
      const frame = frameAt(index - WIDE.reach, WIDE);
      expect(frame.offset).toBeCloseTo(slot.offset, 6);
      expect(frame.width).toBeCloseTo(slot.width, 6);
      expect(frame.presence).toBe(1);
    });
  });

  it('slides between two slots continuously, never jumping', () => {
    const half = frameAt(0.5, WIDE);
    const [, , ballot, near] = WIDE.slots;
    expect(half.offset).toBeCloseTo(((ballot?.offset ?? 0) + (near?.offset ?? 0)) / 2, 6);
    expect(half.width).toBeCloseTo(((ballot?.width ?? 0) + (near?.width ?? 0)) / 2, 6);
    for (let d = -2; d < 2; d += 0.05) {
      expect(Math.abs(frameAt(d + 0.05, WIDE).offset - frameAt(d, WIDE).offset)).toBeLessThan(
        WIDE.pitch
      );
    }
  });

  it('deepens with distance and fades out one step past the reach', () => {
    expect(frameAt(0, WIDE).depth).toBe(0);
    expect(frameAt(-1, WIDE).depth).toBe(1);
    expect(frameAt(2, WIDE).depth).toBe(2);
    expect(frameAt(2.5, WIDE).presence).toBeCloseTo(0.5, 6);
    expect(frameAt(-3, WIDE).presence).toBe(0);
    expect(frameAt(-3, WIDE).offset).toBeLessThan(frameAt(-2, WIDE).offset);
  });
});

describe('the ring', () => {
  it('measures the short way round', () => {
    expect(ringDistance(1, 0, 12)).toBe(1);
    expect(ringDistance(11, 0, 12)).toBe(-1);
    expect(ringDistance(0, 11.5, 12)).toBeCloseTo(0.5, 6);
    expect(ringIndex(-1, 12)).toBe(11);
    expect(ringIndex(12.4, 12)).toBe(0);
  });
});

describe('the release', () => {
  it('reads the newest stretch of samples for speed', () => {
    const samples = [
      { x: 0, t: 0 },
      { x: 10, t: 400 },
      { x: 10, t: 500 },
      { x: 110, t: 500 + SPEED_WINDOW_MS },
    ];
    expect(speedOf(samples)).toBeCloseTo(1, 6);
    expect(speedOf([])).toBe(0);
  });

  it('settles on the nearest step, thrown on by its speed', () => {
    expect(settleAt(0.4, 0, 320, 0, 12)).toBe(0);
    expect(settleAt(0.6, 0, 320, 0, 12)).toBe(1);
    expect(settleAt(0.3, 0.01, 320, 0, 12)).toBe(4);
  });

  it('carries at most half way round the ring, so a fling keeps its direction', () => {
    expect(settleAt(0, 1, 320, 0, 12)).toBe(5);
    expect(settleAt(0, -1, 320, 0, 12)).toBe(-5);
    expect(settleAt(0, 1, 320, 0, 2)).toBe(1);
  });
});
