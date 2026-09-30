/**
 * The site's motion on the canvas (docs/REAL_TIME_DIFFUSION_UI.md §13.5):
 * the durations a state arrives over, read off the press tokens
 * (`press.motion`, the `--np-dur-*` block of the site's stylesheet).
 */

import { press } from '@sync/design-tokens';

export const MOTION = {
  /**
   * A choice pointed at or focused this long has its hover painted: the
   * site's snap transition, over which its hover state arrives.
   */
  hoverDwellMs: press.motion.durationSnapMs,
  /** The nav dock slides in and out over this long, on this curve (`Masthead` `.navDock`). */
  dockRevealMs: press.motion.durationRevealMs,
  easeReveal: press.motion.easeReveal,
} as const;

/** CSS's keyword timing functions, as the easing spec defines them (css-easing-1 §3.1). */
export const CSS_TIMING = {
  ease: [0.25, 0.1, 0.25, 1],
  easeIn: [0.42, 0, 1, 1],
  easeOut: [0, 0, 0.58, 1],
  easeInOut: [0.42, 0, 0.58, 1],
} as const satisfies Record<string, readonly [number, number, number, number]>;
