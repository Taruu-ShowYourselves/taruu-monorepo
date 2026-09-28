/** The document's scroll: a target the position eases toward. Pure. */

export interface Scroll {
  readonly y: number;
  readonly target: number;
}

export const AT_REST: Scroll = { y: 0, target: 0 };

/** The farthest the document scrolls: its height past the viewport, never under zero. */
export const scrollMax = (documentHeight: number, viewportHeight: number): number =>
  Math.max(0, documentHeight - viewportHeight);

const clamp = (y: number, max: number) => Math.min(max, Math.max(0, y));

export const scrollTo = (scroll: Scroll, y: number, max: number): Scroll => ({
  ...scroll,
  target: clamp(y, max),
});

export const scrollBy = (scroll: Scroll, delta: number, max: number): Scroll =>
  scrollTo(scroll, scroll.target + delta, max);

/** Lands at once. */
export const jumpTo = (y: number, max: number): Scroll => ({
  y: clamp(y, max),
  target: clamp(y, max),
});

/** Movement under a pixel is done. */
const REST = 0.5;

/** The position after `dtMs`, easing toward the target with `timeMs`; `snap` lands it at once. */
export function settle(scroll: Scroll, dtMs: number, timeMs: number, snap: boolean): Scroll {
  if (snap || Math.abs(scroll.target - scroll.y) < REST) return { ...scroll, y: scroll.target };
  const y = scroll.y + (scroll.target - scroll.y) * (1 - Math.exp(-dtMs / timeMs));
  return { ...scroll, y };
}
