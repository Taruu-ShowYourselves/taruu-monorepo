/**
 * The motion engine's animations (docs/RTD_ANIMATION.md §4): an animation
 * is a pure function of the time since it began - a value at every moment,
 * and how long it runs - so it can be sampled at any time, sought, reversed
 * and repeated without state. The builders are the three libraries'
 * common vocabulary: a tween from one value to another over a duration on an
 * ease (GSAP `fromTo`, anime.js `animate`, Motion `animate`), keyframes with
 * their positions and per-segment eases, a spring, and the combinators -
 * delay, repeat with its type (loop, reverse, mirror) and delay, speed
 * (GSAP `timeScale`, anime.js `playbackRate`), and map.
 */

import { linear, type Ease } from './easing';
import { mixNumber, type Mix } from './mix';
import { springAt, type SpringPhysics } from './spring';

export interface Animation<T> {
  /** Ms; `Infinity` for one that repeats without end. */
  readonly duration: number;
  /** The value `elapsed` ms after it began; before 0 its first value, after its duration its last. */
  readonly at: (elapsed: number) => T;
}

/** A value held. */
export const hold = <T>(value: T): Animation<T> => ({ duration: 0, at: () => value });

export interface TweenOptions {
  readonly duration: number;
  readonly ease?: Ease;
}

/** From one value to another over a duration on an ease. */
export function fromTo<T>(from: T, to: T, options: TweenOptions, mix: Mix<T>): Animation<T> {
  const ease = options.ease ?? linear;
  const { duration } = options;
  return {
    duration,
    at: (elapsed) => {
      if (duration <= 0 || elapsed >= duration) return to;
      if (elapsed <= 0) return from;
      return mix(from, to, ease(elapsed / duration));
    },
  };
}

export const numberTween = (from: number, to: number, options: TweenOptions): Animation<number> =>
  fromTo(from, to, options, mixNumber);

export interface KeyframeOptions {
  readonly duration: number;
  /** Each keyframe's position in [0, 1] (Motion's `times`); even spacing when absent. */
  readonly times?: readonly number[];
  /** One ease for every segment, or one per segment (Motion's `ease` array, anime.js's per-keyframe ease). */
  readonly ease?: Ease | readonly Ease[];
}

/** Through several values: segment by segment, each on its own ease. */
export function keyframes<T>(
  values: readonly T[],
  options: KeyframeOptions,
  mix: Mix<T>
): Animation<T> {
  const first = values[0];
  if (first === undefined) throw new RangeError('keyframes need a value');
  const last = values[values.length - 1] ?? first;
  const segments = values.length - 1;
  if (segments === 0) return { duration: options.duration, at: () => first };
  const times = options.times ?? values.map((_, i) => i / segments);
  const eases = options.ease;
  const easeOf = (i: number): Ease =>
    eases === undefined ? linear : typeof eases === 'function' ? eases : (eases[i] ?? linear);
  const { duration } = options;
  return {
    duration,
    at: (elapsed) => {
      if (duration <= 0 || elapsed >= duration) return last;
      const t = Math.max(0, elapsed / duration);
      let i = 0;
      while (i < segments - 1 && t > (times[i + 1] ?? 1)) i += 1;
      const t0 = times[i] ?? 0;
      const t1 = times[i + 1] ?? 1;
      const local = t1 === t0 ? 1 : Math.max(0, Math.min(1, (t - t0) / (t1 - t0)));
      return mix(values[i] ?? first, values[i + 1] ?? last, easeOf(i)(local));
    },
  };
}

/** A spring from one number to another: it runs until it rests. */
export function spring(from: number, to: number, physics: SpringPhysics): Animation<number> {
  const sample = springAt(from, to, physics);
  // The settle time is where the sampler reports done: found once.
  let duration = 0;
  for (let ms = 0; !sample(ms).done; ms += 1) duration = ms + 1;
  return { duration, at: (elapsed) => sample(elapsed).value };
}

/** Starts `ms` later, holding its first value until then. */
export const delay = <T>(animation: Animation<T>, ms: number): Animation<T> => ({
  duration: animation.duration + Math.max(0, ms),
  at: (elapsed) => animation.at(elapsed - Math.max(0, ms)),
});

/** Runs at `rate` times its speed (GSAP `timeScale`, anime.js `playbackRate`). */
export const speed = <T>(animation: Animation<T>, rate: number): Animation<T> => ({
  duration: rate > 0 ? animation.duration / rate : Infinity,
  at: (elapsed) => animation.at(elapsed * rate),
});

/** Played backwards. */
export const reversed = <T>(animation: Animation<T>): Animation<T> => ({
  duration: animation.duration,
  at: (elapsed) => animation.at(animation.duration - elapsed),
});

export type RepeatType = 'loop' | 'reverse' | 'mirror';

export interface RepeatOptions {
  /** How many times more it plays; `Infinity` for ever (GSAP `repeat: -1`, anime.js `loop: true`). */
  readonly count: number;
  /**
   * `loop` starts again from the start; `reverse` plays every other pass
   * backwards (GSAP `yoyo`, anime.js `alternate`, Motion `repeatType:
   * 'reverse'`); `mirror` plays every other pass backwards with its ease
   * mirrored too (Motion's `mirror`).
   */
  readonly type?: RepeatType;
  /** Ms between passes (GSAP `repeatDelay`, Motion `repeatDelay`). */
  readonly delay?: number;
}

/**
 * How a value reflects between an animation's first and last: what a
 * `mirror` pass plays - the endpoints swapped, the ease still forwards.
 */
export type Reflect<T> = (value: T, first: T, last: T) => T;

/** A number's reflection: exact for every animation that mixes numbers linearly. */
export const reflectNumber: Reflect<number> = (value, first, last) => first + last - value;

/** Played again `count` times; a `mirror` repeat needs the value's reflection. */
export function repeat<T>(
  animation: Animation<T>,
  options: RepeatOptions,
  reflect?: Reflect<T>
): Animation<T> {
  const pass = animation.duration;
  const gap = Math.max(0, options.delay ?? 0);
  const passes = options.count + 1;
  const cycle = pass + gap;
  const type = options.type ?? 'loop';
  const duration = Number.isFinite(passes) ? passes * pass + (passes - 1) * gap : Infinity;
  if (type === 'mirror' && !reflect) throw new RangeError('a mirror repeat needs a reflection');
  const backward = reversed(animation);
  const first = animation.at(0);
  const last = animation.at(pass);
  /** A backwards pass: `reverse` retraces the forward curve; `mirror` runs it forwards between the swapped ends. */
  const back = (within: number): T =>
    type === 'mirror' && reflect ? reflect(animation.at(within), first, last) : backward.at(within);
  return {
    duration,
    at: (elapsed) => {
      if (pass <= 0) return animation.at(0);
      if (elapsed >= duration) {
        const lastPass = passes - 1;
        return type !== 'loop' && lastPass % 2 === 1 ? back(pass) : animation.at(pass);
      }
      const t = Math.max(0, elapsed);
      const index = Math.floor(t / cycle);
      const within = Math.min(pass, t - index * cycle);
      return type === 'loop' || index % 2 === 0 ? animation.at(within) : back(within);
    },
  };
}

/** Its values mapped. */
export const map = <T, U>(animation: Animation<T>, f: (value: T) => U): Animation<U> => ({
  duration: animation.duration,
  at: (elapsed) => f(animation.at(elapsed)),
});

/** A number animation's rate of change at a moment, units per second (a central difference over one ms). */
export function velocityAt(animation: Animation<number>, elapsed: number): number {
  const before = animation.at(elapsed - 0.5);
  const after = animation.at(elapsed + 0.5);
  return (after - before) * 1000;
}
