/**
 * The motion engine's arithmetic (docs/RTD_ENGINES.md §7): a transition's
 * progress at a clock, a value tweened along it, a value following its
 * target. Pure; every function takes the clock and reduced motion as
 * arguments, so a tick can be replayed. Reduced motion snaps every
 * transition: progress is 1, a follow is at its target.
 */

import { cubicBezier } from '../../runtime/ease';
import type { Follow, Timed } from './transitions';

const clamp = (x: number) => Math.max(0, Math.min(1, x));

/** The curve's samplers, one per transition, made once. */
const curves = new WeakMap<Timed, (x: number) => number>();
const curve = (transition: Timed): ((x: number) => number) => {
  if (transition.ease === 'linear') return clamp;
  const made = curves.get(transition);
  if (made) return made;
  const sampler = cubicBezier(transition.ease);
  curves.set(transition, sampler);
  return sampler;
};

/** How far a transition begun at `since` has come by `now`, eased, 0 to 1. */
export const progress = (
  since: number,
  now: number,
  transition: Timed,
  reducedMotion: boolean
): number =>
  reducedMotion || transition.ms <= 0 ? 1 : curve(transition)(clamp((now - since) / transition.ms));

/** A value between two along a transition: `from` at its start, `to` at its end. */
export const tween = (
  from: number,
  to: number,
  since: number,
  now: number,
  transition: Timed,
  reducedMotion: boolean
): number => from + (to - from) * progress(since, now, transition, reducedMotion);

/** A transition leaving: whole until it begins, gone at its end. The pair with `progress` is convex. */
export const leaving = (
  until: number,
  now: number,
  transition: Timed,
  reducedMotion: boolean
): number => 1 - progress(until - transition.ms, now, transition, reducedMotion);

/**
 * A value one tick closer to its target: an exponential approach with the
 * follow's time constant, so a target that moves is followed from wherever
 * the value is. Reduced motion is at the target.
 */
export const follow = (
  current: number,
  target: number,
  dtMs: number,
  transition: Follow,
  reducedMotion: boolean
): number =>
  reducedMotion ? target : current + (target - current) * (1 - Math.exp(-dtMs / transition.timeMs));
