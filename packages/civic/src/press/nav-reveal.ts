/**
 * The nav dock's reveal: which homepage sections call the pinned dock over
 * them, and the test that shows it. The masthead's dock stays tucked above
 * the viewport until a reveal section stands under it; the readable site
 * marks those sections `[data-nav-reveal]` from this table, and the
 * diffusion canvas reads the same table for its own dock, so the two cannot
 * disagree about where the nav stands.
 */

/**
 * `latch`: once the section has reached the top, the dock stays for the rest
 * of the page. `hold`: the dock shows only while the section is under it.
 */
export type NavReveal = 'latch' | 'hold';

/** The homepage's reveal sections, by the section ids both faces use. */
export const NAV_REVEAL: Readonly<Record<string, NavReveal>> = {
  // The town's desk: from here on the nav stands for the rest of the page.
  'consensus-desk': 'latch',
  // The locality desk and the thesis chapters ask for the nav only while on
  // screen, so it stays out of the carousel's frame between them.
  'locality-desk': 'hold',
  claim: 'hold',
};

/** The site's attribute value for a section: `""` latches, `"hold"` holds. */
export const navRevealAttr = (section: keyof typeof NAV_REVEAL): '' | 'hold' =>
  NAV_REVEAL[section] === 'hold' ? 'hold' : '';

/**
 * Slack on the reveal test, CSS px: the page rests on section edges, and the
 * edge it rests on puts a desk's top within a pixel or two of the dock's own
 * height - a test for exactly that height lost the race by three pixels and
 * left the reader on the desk with no nav until the next swipe.
 */
export const NAV_REVEAL_SLACK_PX = 48;

/** A reveal section's edges relative to the viewport's top, in the dock's px. */
export interface RevealEdges {
  readonly mode: NavReveal;
  readonly top: number;
  readonly bottom: number;
}

/**
 * Whether the dock shows: some reveal section has reached the dock (its top
 * within the dock's height and the slack), and - if it holds rather than
 * latches - is still under it.
 */
export function dockRevealed(
  reveals: readonly RevealEdges[],
  dockHeight: number,
  slack: number = NAV_REVEAL_SLACK_PX
): boolean {
  const threshold = dockHeight + slack;
  return reveals.some(({ mode, top, bottom }) => {
    if (top > threshold) return false;
    return mode === 'hold' ? bottom >= dockHeight - slack : true;
  });
}
