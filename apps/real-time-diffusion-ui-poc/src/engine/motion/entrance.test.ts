import { press } from '@sync/design-tokens';
import { describe, expect, it } from 'vitest';
import { drive, NO_MOTION, poseAt, type Motion } from './drive';
import { linear } from './easing';
import { entrances, NOT_SEEN, shareOnScreen, type Host, type Seen } from './entrance';
import { rgbOfHex } from './mix';
import { restPose } from './pose';

const rest = restPose({
  back: rgbOfHex(press.colors.paper)!,
  fore: rgbOfHex(press.colors.ink)!,
  accent: rgbOfHex(press.colors.red)!,
});
const host: Host = {
  id: 'join',
  rect: { x: 0, y: 1000, width: 800, height: 800 },
  threshold: 0.25,
  ms: 600,
  rise: 32,
  rows: [
    { id: 'kicker', body: { x: 0, y: 1100, width: 400, height: 40 }, delayMs: 0, fades: false },
    { id: 'tiles', body: { x: 0, y: 1000, width: 800, height: 800 }, delayMs: 120, fades: true },
  ],
};

const step = (seen: Seen, motion: Motion, top: number, now: number, painted = true) => {
  const next = entrances({
    hosts: [host],
    seen,
    view: { top, bottom: top + 900 },
    painted: () => painted,
    rest: () => rest,
    ease: linear,
    now,
  });
  return { seen: next.seen, motion: drive(motion, next.aims, now) };
};

describe('the entrance', () => {
  it("measures a host's share on screen as IntersectionObserver does", () => {
    expect(shareOnScreen(host.rect, 0, 900)).toBe(0);
    expect(shareOnScreen(host.rect, 300, 1200)).toBeCloseTo(0.25, 9);
    expect(shareOnScreen(host.rect, 1000, 1900)).toBe(1);
  });

  it('holds its rows back while armed on screen, then plays each after its delay, once', () => {
    // Off screen: nothing held.
    let s = step(NOT_SEEN, NO_MOTION, 0, 0);
    expect(s.motion.size).toBe(0);
    // A sliver on screen, under the threshold: the rows are held at the paper, lowered.
    s = step(s.seen, s.motion, 150, 100);
    expect(s.seen.has('join')).toBe(false);
    expect(poseAt(s.motion.get('kicker')!, 100)).toMatchObject({ opacity: 0, y: 32 });
    expect(poseAt(s.motion.get('tiles')!, 100)).toMatchObject({ opacity: 0, y: 0 });
    // Past the threshold, but its keyframes not there: still held.
    s = step(s.seen, s.motion, 300, 200, false);
    expect(s.seen.has('join')).toBe(false);
    // Painted: it plays.
    s = step(s.seen, s.motion, 300, 300);
    expect(s.seen.get('join')).toBe(300);
    s = step(s.seen, s.motion, 300, 600);
    expect(poseAt(s.motion.get('kicker')!, 600).opacity).toBeCloseTo(0.5, 9);
    expect(poseAt(s.motion.get('kicker')!, 600).y).toBeCloseTo(16, 9);
    // The tiles wait out their delay.
    expect(poseAt(s.motion.get('tiles')!, 400).opacity).toBe(0);
    expect(poseAt(s.motion.get('tiles')!, 720).opacity).toBeCloseTo(0.5, 9);
    // Settled, the rows are dropped; scrolled away and back, nothing is held again.
    s = step(s.seen, s.motion, 300, 1100);
    s = step(s.seen, s.motion, 0, 1200);
    s = step(s.seen, s.motion, 300, 1300);
    expect(s.motion.size).toBe(0);
  });

  it('keeps the seen hosts as they were while none plays', () => {
    const idle = entrances({
      hosts: [host],
      seen: NOT_SEEN,
      view: { top: 0, bottom: 900 },
      painted: () => true,
      rest: () => rest,
      ease: linear,
      now: 0,
    });
    expect(idle.seen).toBe(NOT_SEEN);
  });

  it('plays a host taller than its threshold can show once it fills the view', () => {
    const tall: Host = { ...host, rect: { ...host.rect, height: 4000 } };
    const at = (top: number) =>
      entrances({
        hosts: [tall],
        seen: NOT_SEEN,
        view: { top, bottom: top + 900 },
        painted: () => true,
        rest: () => rest,
        ease: linear,
        now: 0,
      }).seen.has('join');
    // 900 of 4000 is under the 0.25 threshold: the most that can show plays it.
    expect(at(500)).toBe(false);
    expect(at(1000)).toBe(true);
  });
});
