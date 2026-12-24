/**
 * The motion tokens' durations as script reads them (docs/DESIGN_TOKENS.md
 * §4 Motion): resolved by the page, so the reduced-motion set's zeros reach
 * script-driven motion exactly as they reach CSS. Script never hand-sets a
 * length of motion; it reads the token that names the move.
 */

/** The duration tokens script reads. */
export const MOTION_DURATION = {
  /** A control's answer: a value changing in place. */
  swap: '--uxy-motion-duration-swap',
  /** Camera moves, count-ups, a headline's rise. */
  scene: '--uxy-motion-duration-scene',
  /** The one period of every breathing loop; a step player counts its steps in it. */
  loop: '--uxy-motion-duration-loop',
} as const;

export type MotionDurationToken = (typeof MOTION_DURATION)[keyof typeof MOTION_DURATION];

const MS_PER_S = 1000;

/** A CSS time as written ('240ms', '0.72s', '0s') in ms; anything unreadable is 0. */
export function parseDuration(value: string): number {
  const written = value.trim();
  const amount = parseFloat(written);
  if (!Number.isFinite(amount) || amount < 0) return 0;
  if (written.endsWith('ms')) return amount;
  return written.endsWith('s') ? amount * MS_PER_S : amount;
}

/** A motion token's duration in ms as the page resolves it at `element`. */
export const durationOf = (element: Element, name: MotionDurationToken): number =>
  parseDuration(getComputedStyle(element).getPropertyValue(name));
