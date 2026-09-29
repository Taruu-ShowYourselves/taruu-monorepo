/**
 * Parity with the readable homepage (docs/REAL_TIME_DIFFUSION_UI.md §13.10,
 * A7): what the two faces' section census may differ by. Every number is set
 * from a measured run and says which.
 */
export const PARITY = {
  /** The reference viewport, CSS px: the site's laptop reading, the browser acceptance's. */
  viewport: { width: 1440, height: 900 },
  /**
   * A section's height on the two faces may differ by this many CSS px. Set
   * from the first parity run (2026-09-29): the site's viewport sheets read
   * 886-887 at a 900 viewport (`100svh` against the test's viewport) and the
   * canvas's 901, 14 apart; the colophon 27 apart (one wrap between the
   * canvas's measured advances and the browser's). A whole row of anything -
   * a ballot, a route, a queue line - is more.
   */
  sectionPx: 32,
  /**
   * A painted frame's paper, ink and red may sit this far from the press
   * tokens, in 8-bit levels along the RGB diagonal (the colour arm: each
   * pixel to its nearest token, each cluster's median against it). Set from
   * the first colour run (2026-09-29) at the plain look: the paper settles
   * within a few levels, the glyph ink under ten, the red drum gained back
   * to the site's red within the twenties (§13.3's bench).
   */
  inkLevels: 32,
} as const;
