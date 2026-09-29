/**
 * The motion engine's table (docs/RTD_ENGINES.md §7): every movement on the
 * canvas names one transition here, and nothing else holds a duration or a
 * curve. Read off the press tokens (`press.motion`, the site's `--np-dur-*`
 * and `--np-ease-*`) and the presenter's limits; no literal of its own. Only
 * the presenter's transform and blend move (parent §9): nothing repaints for
 * motion.
 */

import { press } from '@sync/design-tokens';
import type { Bezier } from '../../runtime/ease';
import { RUNTIME } from '../../runtime/limits';
import { MOTION } from '../../tokens/motion';

/** A movement over a fixed span on a curve: a crossfade, a slide. */
export interface Timed {
  readonly ms: number;
  readonly ease: Bezier | 'linear';
}

/** A movement that follows its target with a time constant: it is interruptible by construction. */
export interface Follow {
  readonly timeMs: number;
  /** How far it goes, as a share of the choice's own size. */
  readonly amount: number;
}

/** A wait before a movement: the dwell past which a hover is painted. */
export interface Delay {
  readonly ms: number;
}

export const TRANSITIONS = {
  /** Hover and focus magnify the choice's own pixels toward this share. */
  lift: { timeMs: RUNTIME.present.liftMs, amount: RUNTIME.present.lift } satisfies Follow,
  /** A press presses them in. */
  press: { timeMs: RUNTIME.present.liftMs, amount: RUNTIME.present.press } satisfies Follow,
  /** A state's painted keyframe crossfades in over its rest frame (§13.5). */
  variant: { ms: RUNTIME.present.crossfadeMs, ease: 'linear' } satisfies Timed,
  /** A newer keyframe crossfades in over the one it replaces; a drift successor no faster than its predecessor aged (§13.4). */
  keyframe: { ms: RUNTIME.present.crossfadeMs, ease: 'linear' } satisfies Timed,
  /** The nav dock slides in and out on the site's reveal transition (§13.6). */
  reveal: { ms: MOTION.dockRevealMs, ease: MOTION.easeReveal } satisfies Timed,
  /** A choice pointed at or focused this long has its hover painted: the site's snap transition. */
  dwell: { ms: MOTION.hoverDwellMs } satisfies Delay,
  /** The site's own state transition, for a movement the table has no finer name for. */
  snap: { ms: press.motion.durationSnapMs, ease: press.motion.ease } satisfies Timed,
} as const;

export type Transition = keyof typeof TRANSITIONS;
