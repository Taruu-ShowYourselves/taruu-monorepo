import { press } from '@sync/design-tokens';
import { describe, expect, it } from 'vitest';
import { drive, NO_MOTION, poseAt, type Motion } from './drive';
import { linear } from './easing';
import {
  entrances,
  NOT_ENTERED,
  NOT_SEEN,
  settled,
  shareOnScreen,
  SHOWN,
  type Entering,
  type Host,
  type Seen,
} from './entrance';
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

interface Tick {
  readonly state: Entering;
  readonly motion: Motion;
}

const step = (
  { state, motion }: Tick,
  top: number,
  now: number,
  { painted = true, underlaid = true } = {}
): Tick => {
  const next = entrances({
    hosts: [host],
    state,
    view: { top, bottom: top + 900 },
    painted: () => painted,
    underlaid: () => underlaid,
    rest: () => rest,
    ease: linear,
    now,
  });
  return { state: next.state, motion: drive(motion, next.aims, now) };
};

const START: Tick = { state: NOT_ENTERED, motion: NO_MOTION };

describe('the entrance', () => {
  it("measures a host's share on screen as IntersectionObserver does", () => {
    expect(shareOnScreen(host.rect, 0, 900)).toBe(0);
    expect(shareOnScreen(host.rect, 300, 1200)).toBeCloseTo(0.25, 9);
    expect(shareOnScreen(host.rect, 1000, 1900)).toBe(1);
  });

  it('holds its rows back while armed on screen, then plays each after its delay, once', () => {
    // Off screen: nothing held.
    let s = step(START, 0, 0);
    expect(s.motion.size).toBe(0);
    // A sliver on screen, under the threshold: the rows are held at what lies under them, lowered.
    s = step(s, 150, 100);
    expect(s.state.seen.has('join')).toBe(false);
    expect(s.state.held.has('join')).toBe(true);
    expect(poseAt(s.motion.get('kicker')!, 100)).toMatchObject({ opacity: 0, y: 32 });
    expect(poseAt(s.motion.get('tiles')!, 100)).toMatchObject({ opacity: 0, y: 0 });
    // Past the threshold, but its keyframes not there: still held.
    s = step(s, 300, 200, { painted: false });
    expect(s.state.seen.has('join')).toBe(false);
    // Painted: it plays.
    s = step(s, 300, 300);
    expect(s.state.seen.get('join')).toBe(300);
    expect(s.state.held.size).toBe(0);
    s = step(s, 300, 600);
    expect(poseAt(s.motion.get('kicker')!, 600).opacity).toBeCloseTo(0.5, 9);
    expect(poseAt(s.motion.get('kicker')!, 600).y).toBeCloseTo(16, 9);
    // The tiles wait out their delay.
    expect(poseAt(s.motion.get('tiles')!, 400).opacity).toBe(0);
    expect(poseAt(s.motion.get('tiles')!, 720).opacity).toBeCloseTo(0.5, 9);
    // Settled, the rows are dropped; scrolled away and back, nothing is held again.
    s = step(s, 300, 1100);
    s = step(s, 0, 1200);
    s = step(s, 300, 1300);
    expect(s.motion.size).toBe(0);
  });

  it('holds nothing back over its paper alone, and is shown as it stands when due', () => {
    // On screen without the model's painting under its rows: nothing held.
    let s = step(START, 150, 100, { underlaid: false });
    expect(s.motion.size).toBe(0);
    expect(s.state.held.size).toBe(0);
    // Due: seen without playing, and settled at once.
    s = step(s, 300, 200, { underlaid: false });
    expect(s.state.seen.get('join')).toBe(SHOWN);
    expect(settled(host, s.state.seen, 200)).toBe(true);
    expect(s.motion.size).toBe(0);
    // The underlay arriving after it is seen changes nothing.
    s = step(s, 300, 300);
    expect(s.motion.size).toBe(0);
  });

  it('keeps holding once held, though what lies under its rows leaves', () => {
    let s = step(START, 150, 100);
    s = step(s, 160, 150, { underlaid: false });
    expect(s.state.held.has('join')).toBe(true);
    expect(poseAt(s.motion.get('kicker')!, 150).opacity).toBe(0);
    // Due: it plays, as it was held back.
    s = step(s, 300, 200, { underlaid: false });
    expect(s.state.seen.get('join')).toBe(200);
  });

  it('keeps its state as it was while nothing changes', () => {
    const idle = entrances({
      hosts: [host],
      state: NOT_ENTERED,
      view: { top: 0, bottom: 900 },
      painted: () => true,
      underlaid: () => true,
      rest: () => rest,
      ease: linear,
      now: 0,
    });
    expect(idle.state).toBe(NOT_ENTERED);
  });

  it('plays a host taller than its threshold can show once it fills the view', () => {
    const tall: Host = { ...host, rect: { ...host.rect, height: 4000 } };
    const at = (top: number) => {
      const input = {
        hosts: [tall],
        view: { top, bottom: top + 900 },
        painted: () => true,
        underlaid: () => true,
        rest: () => rest,
        ease: linear,
        now: 0,
      };
      // Held first, as scrolling down to it holds it.
      const armed = entrances({ ...input, state: NOT_ENTERED });
      return entrances({ ...input, state: armed.state }).state.seen.has('join');
    };
    // 900 of 4000 is under the 0.25 threshold: the most that can show plays it.
    expect(at(500)).toBe(false);
    expect(at(1000)).toBe(true);
  });

  it('is settled once its last row is at rest', () => {
    const seen: Seen = new Map([['join', 100]]);
    expect(settled(host, NOT_SEEN, 10_000)).toBe(false);
    // The tiles start 120 ms in and take 600.
    expect(settled(host, seen, 100 + 120 + 600)).toBe(false);
    expect(settled(host, seen, 100 + 120 + 601)).toBe(true);
  });
});
