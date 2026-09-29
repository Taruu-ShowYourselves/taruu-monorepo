import { press } from '@sync/design-tokens';
import { describe, expect, it } from 'vitest';
import { drive, NO_MOTION, poseAt, posesAt, type Aim } from './drive';
import { cubicBezier } from './easing';
import { rgbOfHex } from './mix';
import { restPose, type Pose } from './pose';
import type { Transition } from './value';

const INK = rgbOfHex(press.colors.ink)!;
const RED = rgbOfHex(press.colors.red)!;
const SNAP: Transition = {
  type: 'tween',
  duration: press.motion.durationSnapMs,
  ease: cubicBezier(press.motion.ease),
};
const PAPER = rgbOfHex(press.colors.paper)!;
const rest = restPose({ back: PAPER, fore: INK, accent: RED });
const hover: Pose = { ...rest, back: INK, fore: PAPER, accent: PAPER };
const pressed: Pose = { ...rest, back: RED, fore: PAPER, accent: PAPER, y: 2 };
const lightness = (pose: Pose) => pose.back[0] + pose.back[1] + pose.back[2];
const aim = (id: string, pose: Pose, transition: Transition = SNAP): Aim => ({
  id,
  pose,
  rest,
  transition,
});

describe('the driver', () => {
  it('moves an aimed element to its pose over the transition, and holds it there', () => {
    const t0 = 1000;
    const m = drive(NO_MOTION, [aim('a', hover)], t0);
    expect(lightness(poseAt(m.get('a')!, t0))).toBeCloseTo(lightness(rest), 6);
    const half = lightness(poseAt(m.get('a')!, t0 + 60));
    expect(half).toBeLessThan(lightness(rest));
    expect(half).toBeGreaterThan(lightness(hover));
    expect(lightness(poseAt(m.get('a')!, t0 + 500))).toBeCloseTo(lightness(hover), 6);
    // Aimed again at the same pose: the same tracks.
    expect(drive(m, [aim('a', hover)], t0 + 200).get('a')!.colours.back).toEqual(
      m.get('a')!.colours.back
    );
  });

  it('turns back from where it is when the aim changes mid-move', () => {
    const t0 = 0;
    const toward = drive(NO_MOTION, [aim('a', hover)], t0);
    const mid = poseAt(toward.get('a')!, 40).back;
    const pressedNow = drive(toward, [aim('a', pressed)], 40);
    poseAt(pressedNow.get('a')!, 40).back.forEach((channel, i) => {
      expect(channel).toBeCloseTo(mid[i] ?? 0, 6);
    });
    const landed = poseAt(pressedNow.get('a')!, 1000);
    landed.back.forEach((channel, i) => {
      expect(channel).toBeCloseTo(RED[i] ?? 0, 6);
    });
    expect(landed.y).toBe(2);
  });

  it('sends an element no longer aimed back to rest, then drops it once settled', () => {
    const on = drive(NO_MOTION, [aim('a', hover)], 0);
    const off = drive(on, [], 500);
    expect(off.has('a')).toBe(true);
    expect(lightness(poseAt(off.get('a')!, 500))).toBeCloseTo(lightness(hover), 6);
    expect(lightness(poseAt(off.get('a')!, 560))).toBeGreaterThan(lightness(hover));
    expect(drive(off, [], 1000).has('a')).toBe(false);
    // An element aimed at rest that never moved is not held.
    expect(drive(NO_MOTION, [aim('b', rest)], 0).size).toBe(0);
  });

  it('lands at once under an instant transition (reduced motion)', () => {
    const m = drive(NO_MOTION, [aim('a', pressed, { type: 'instant' })], 0);
    const now = poseAt(m.get('a')!, 0);
    expect(now.y).toBe(2);
    now.back.forEach((channel, i) => {
      expect(channel).toBeCloseTo(RED[i] ?? 0, 6);
    });
  });

  it('samples only the poses that show, in the order given', () => {
    const m = drive(NO_MOTION, [aim('far', hover), aim('near', hover)], 0);
    const shown = posesAt(m, 300, (id) => (id === 'near' ? 0 : 1));
    expect(shown.map(({ id }) => id)).toEqual(['near', 'far']);
    expect(posesAt(m, 0, () => 0)).toEqual([]);
  });
});
