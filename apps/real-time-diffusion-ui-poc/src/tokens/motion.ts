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
