/**
 * The motion engine's live values (docs/RTD_ANIMATION.md §3, §4): a value that
 * follows a target which changes while it moves - Motion's motion values
 * and `useSpring`, anime.js's `createAnimatable`, GSAP's `quickTo`. A new
 * target starts a new animation from where the value is, carrying its
 * velocity into a spring, so a hover left mid-rise turns back smoothly. Pure:
 * a track is data; the clock is an argument.
 */

import { delay as delayed, numberTween, spring, velocityAt, type Animation } from './animation';
import type { Ease } from './easing';
import type { SpringPhysics } from './spring';

/** How a value moves to a new target; `delay` ms held first (GSAP's and Motion's `delay`). */
export type Transition =
  | {
      readonly type: 'spring';
      readonly physics: Omit<SpringPhysics, 'velocity'>;
      readonly delay?: number;
    }
  | {
      readonly type: 'tween';
      readonly duration: number;
      readonly ease: Ease;
      readonly delay?: number;
    }
  /** At once: reduced motion, or an instant state. */
  | { readonly type: 'instant' };

export interface Track {
  readonly animation: Animation<number>;
  readonly startedAt: number;
  readonly target: number;
}

/** A track at rest at a value. */
export const at = (value: number, now = 0): Track => ({
  animation: { duration: 0, at: () => value },
  startedAt: now,
  target: value,
});

export const valueOf = (track: Track, now: number): number =>
  track.animation.at(now - track.startedAt);

export const settledAt = (track: Track): number => track.startedAt + track.animation.duration;

export const isMoving = (track: Track, now: number): boolean => now < settledAt(track);

/** The track bound for `target` from where it is at `now`; the same track when the target holds. */
export function retarget(track: Track, target: number, now: number, transition: Transition): Track {
  if (target === track.target) return track;
  const from = valueOf(track, now);
  if (transition.type === 'instant' || from === target) return at(target, now);
  const wait = transition.delay ?? 0;
  if (transition.type === 'tween') {
    return {
      animation: delayed(
        numberTween(from, target, { duration: transition.duration, ease: transition.ease }),
        wait
      ),
      startedAt: now,
      target,
    };
  }
  // A delayed spring starts from rest: the value holds through the delay.
  const velocity =
    wait === 0 && isMoving(track, now) ? velocityAt(track.animation, now - track.startedAt) : 0;
  return {
    animation: delayed(spring(from, target, { ...transition.physics, velocity }), wait),
    startedAt: now,
    target,
  };
}
