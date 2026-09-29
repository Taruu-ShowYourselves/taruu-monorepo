/**
 * The motion engine's live values (docs/RTD_ANIMATION.md §3, §4): a value that
 * follows a target which changes while it moves - Motion's motion values
 * and `useSpring`, anime.js's `createAnimatable`, GSAP's `quickTo`. A new
 * target starts a new animation from where the value is, carrying its
 * velocity into a spring, so a hover left mid-rise turns back smoothly. Pure:
 * a track is data; the clock is an argument.
 */

import { numberTween, spring, velocityAt, type Animation } from './animation';
import type { Ease } from './easing';
import type { SpringPhysics } from './spring';

/** How a value moves to a new target. */
export type Transition =
  | { readonly type: 'spring'; readonly physics: Omit<SpringPhysics, 'velocity'> }
  | { readonly type: 'tween'; readonly duration: number; readonly ease: Ease }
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
  if (transition.type === 'tween') {
    return {
      animation: numberTween(from, target, {
        duration: transition.duration,
        ease: transition.ease,
      }),
      startedAt: now,
      target,
    };
  }
  const velocity = isMoving(track, now) ? velocityAt(track.animation, now - track.startedAt) : 0;
  return {
    animation: spring(from, target, { ...transition.physics, velocity }),
    startedAt: now,
    target,
  };
}
