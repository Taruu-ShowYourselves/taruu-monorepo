import { describe, expect, it } from 'vitest';
import {
  SPEED_WINDOW_MS,
  frameAt,
  framesFor,
  layoutFor,
  ringDistance,
  ringIndex,
  settleAt,
  springRate,
  springAt,
  springRests,
  withoutOvershoot,
  coastOf,
  facesAt,
  speedOf,
} from './spotlight';

const GAP = 22;
const WIDE = framesFor(1280, GAP);
const PHONE = framesFor(342, 8);

describe('framesFor', () => {
  it('takes the board’s fan of five on a row as wide as the ballot, three on a phone', () => {
    expect(layoutFor(1280).widths).toHaveLength(3);
    expect(WIDE.slots).toHaveLength(5);
    expect(WIDE.reach).toBe(2);
    expect(PHONE.slots).toHaveLength(3);
    expect(PHONE.reach).toBe(1);
  });

  it('stands each card at the board’s size: the ballot 600, near 250, far 200', () => {
    expect(WIDE.slots.map((slot) => slot.width)).toEqual([200, 250, 600, 250, 200]);
    expect(WIDE.slots.map((slot) => slot.height)).toEqual([300, 360, null, 360, 300]);
    // The fan is wider than the row: its outer cards run past the page's edges.
    const [farBack, , , , farAhead] = WIDE.slots;
    expect((farAhead?.offset ?? 0) + (farAhead?.width ?? 0) / 2).toBeGreaterThan(1280 / 2);
    expect(farBack?.offset).toBeCloseTo(-(farAhead?.offset ?? 0), 6);
  });

  it('spaces the cards by one gap: near at half of each away', () => {
    const [, , ballot, near, far] = WIDE.slots;
    expect(ballot?.offset).toBe(0);
    expect(near?.offset).toBe(300 + GAP + 125);
    expect(far?.offset).toBe(300 + GAP + 250 + GAP + 100);
    expect(WIDE.pitch).toBe(near?.offset);
  });

  it('leans and fades with depth: 2° and 0.85 near, 4° and 0.5 far', () => {
    expect(WIDE.slots.map((slot) => slot.tilt)).toEqual([4, 2, 0, 2, 4]);
    expect(WIDE.slots.map((slot) => slot.fade)).toEqual([0.5, 0.85, 1, 0.85, 0.5]);
  });

  it('on a phone makes the ballot the row and its neighbours as wide, a gap past its edges', () => {
    expect(PHONE.slots.map((slot) => slot.width)).toEqual([342, 342, 342]);
    expect(PHONE.pitch).toBe(342 + 8);
    expect(PHONE.slots[0]?.tilt).toBe(1.5);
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

  it('leans and fades between two slots continuously', () => {
    const half = frameAt(1.5, WIDE);
    expect(half.tilt).toBeCloseTo(3, 6);
    expect(half.fade).toBeCloseTo(0.675, 6);
    expect(half.height).toBeCloseTo(330, 6);
    // Unmeasured, between the ballot and a neighbour the height is the nearer one's.
    expect(frameAt(0.3, WIDE).height).toBeNull();
    expect(frameAt(0.7, WIDE).height).toBe(360);
  });

  it("eases the height through the live ballot's own, and keeps the ballot's natural height at rest", () => {
    const ballot = 500;
    expect(frameAt(0, WIDE, ballot).height).toBeNull();
    expect(frameAt(0.49, WIDE, ballot).height).toBeCloseTo(500 - 140 * 0.49, 6);
    expect(frameAt(0.51, WIDE, ballot).height).toBeCloseTo(500 - 140 * 0.51, 6);
    // No step at the halfway mark: a hundredth of a step moves the height by a hundredth of 140.
    const jump = Math.abs(
      (frameAt(0.51, WIDE, ballot).height ?? 0) - (frameAt(0.49, WIDE, ballot).height ?? 0)
    );
    expect(jump).toBeCloseTo(140 * 0.02, 6);
    expect(frameAt(-0.5, WIDE, ballot).height).toBeCloseTo(430, 6);
    expect(frameAt(1, WIDE, ballot).height).toBe(360);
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
    expect(settleAt(0.4, 0, 0, 12)).toBe(0);
    expect(settleAt(0.6, 0, 0, 12)).toBe(1);
    expect(settleAt(0.3, 3.2, 0, 12)).toBe(4);
  });

  it('carries at most half way round the ring, so a fling keeps its direction', () => {
    expect(settleAt(0, 320, 0, 12)).toBe(5);
    expect(settleAt(0, -320, 0, 12)).toBe(-5);
    expect(settleAt(0, 320, 0, 2)).toBe(1);
  });
});

describe('the glide spring', () => {
  const SCENE = 720;
  const TOLERANCE = 0.5 / (2 * 600);
  const rate = springRate(SCENE, TOLERANCE);

  it('lands a step from rest within its tolerance in the scene, and not much before', () => {
    expect(Math.abs(springAt(1, 0, rate, SCENE).offset)).toBeLessThanOrEqual(TOLERANCE * 1.0001);
    expect(Math.abs(springAt(1, 0, rate, SCENE * 0.8).offset)).toBeGreaterThan(TOLERANCE);
  });

  it('never passes its mark, however it starts', () => {
    for (const [offset, velocity] of [
      [1, 0],
      [1, -0.5],
      [-2, 0.4],
      [1, 0.01],
      [3, -rate * 3],
    ] as const) {
      const start = withoutOvershoot(offset, velocity, rate);
      for (let t = 0; t <= SCENE * 2; t += 4) {
        expect(
          Math.sign(springAt(offset, start, rate, t).offset) * Math.sign(offset)
        ).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it("keeps the speed it is handed: a release glides on at the finger's speed", () => {
    const start = withoutOvershoot(1, -0.001, rate);
    expect(start).toBe(-0.001);
    expect(springAt(1, start, rate, 0).velocity).toBeCloseTo(-0.001, 9);
  });

  it('launched at its fastest it decays like an ease-out, landing sooner than from rest', () => {
    const kick = withoutOvershoot(1, -Infinity, rate);
    expect(kick).toBeCloseTo(-rate, 12);
    const at = (t: number) => springAt(1, kick, rate, t).offset;
    expect(at(SCENE / 4)).toBeLessThan(springAt(1, 0, rate, SCENE / 4).offset);
    expect(springRests(springAt(1, kick, rate, SCENE), rate, TOLERANCE)).toBe(true);
  });

  it('coasts a speed as far as the spring spends it', () => {
    expect(coastOf(rate * 2, rate)).toBeCloseTo(2, 12);
  });
});

describe('facesAt', () => {
  const band = 240 / 720;

  it('shows the ballot in the middle and the preview a step away, either way round', () => {
    for (const side of [1, -1]) {
      expect(facesAt(0, band)).toEqual({ ballot: 1, preview: 0 });
      expect(facesAt(side, band)).toEqual({ ballot: 0, preview: 1 });
    }
  });

  it('fades one out before the other fades in, never two layouts at once', () => {
    for (let d = 0; d <= 1; d += 0.01) {
      const { ballot, preview } = facesAt(d, band);
      expect(Math.min(ballot, preview)).toBe(0);
    }
    expect(facesAt(0.5, band)).toEqual({ ballot: 0, preview: 0 });
    expect(facesAt(0.5 - band / 2, band).ballot).toBe(1);
    expect(facesAt(0.5 + band / 2, band).preview).toBe(1);
  });

  it('trades at once with no band (motion reduced)', () => {
    expect(facesAt(0.49, 0)).toEqual({ ballot: 1, preview: 0 });
    expect(facesAt(0.5, 0)).toEqual({ ballot: 0, preview: 1 });
  });
});
