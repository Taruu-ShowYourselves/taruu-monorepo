/**
 * Ambient loops (docs/RTD_ANIMATION.md §4): a mark that moves for ever, as a
 * CSS `infinite` animation declares it. Its keyframes set named numbers at
 * their offsets; an offset the rule leaves out, and the whole of its delay,
 * show the element's own style (its base); the timing function eases each
 * interval between keyframes; `alternate` plays every other pass backwards,
 * its ease with it. Pure: a loop's values are a function of the time since
 * its element began to show it.
 */

import { keyframes, repeat, type Animation } from './animation';
import type { Ease } from './easing';
import { mixRecord } from './mix';

export interface LoopFrame<K extends string> {
  /** Its offset in the pass, 0 to 1: the rule's percentage. */
  readonly at: number;
  readonly values: Readonly<Record<K, number>>;
}

export interface Loop<K extends string> {
  /** One pass, ms (`animation-duration`). */
  readonly ms: number;
  /** `animation-delay`, ms: the base shows until then. */
  readonly delayMs: number;
  /** `animation-timing-function`, over each interval between keyframes. */
  readonly ease: Ease;
  /** `animation-direction: alternate`. */
  readonly alternate: boolean;
  /** The element's own style: what an offset the rule leaves out holds. */
  readonly base: Readonly<Record<K, number>>;
  readonly frames: readonly LoopFrame<K>[];
}

/** Each loop's passes, built once. */
const built = new WeakMap<object, Animation<Readonly<Record<string, number>>>>();

function passesOf<K extends string>(loop: Loop<K>): Animation<Readonly<Record<K, number>>> {
  const made = built.get(loop);
  if (made) return made;
  const frames = [...loop.frames].sort((a, b) => a.at - b.at);
  const first = frames[0];
  const last = frames.at(-1);
  if (!first || first.at > 0) frames.unshift({ at: 0, values: loop.base });
  if (!last || last.at < 1) frames.push({ at: 1, values: loop.base });
  const pass = keyframes(
    frames.map(({ values }) => values),
    { duration: loop.ms, times: frames.map(({ at }) => at), ease: loop.ease },
    mixRecord<K>()
  );
  const passes = repeat(pass, { count: Infinity, type: loop.alternate ? 'reverse' : 'loop' });
  built.set(loop, passes);
  return passes;
}

/** A loop's values `elapsed` ms after its element began to show it. */
export const loopAt = <K extends string>(
  loop: Loop<K>,
  elapsed: number
): Readonly<Record<K, number>> =>
  elapsed < loop.delayMs ? loop.base : passesOf(loop).at(elapsed - loop.delayMs);
