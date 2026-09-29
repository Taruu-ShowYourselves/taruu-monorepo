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
   * How far a painted frame's paper, ink and red may sit from the press
   * tokens, in 8-bit levels along the RGB diagonal (the colour arm: each
   * pixel to its nearest token within that token's reach, each cluster's
   * median against it). Every plane settles onto its token before the frame
   * is encoded (docs §13.1, bench34): on the opening's live guides the red
   * lands within 4, the ink within 1 and the paper within 5 of the tokens,
   * and on the screen - through the keyframe's JPEG and the presenter's
   * scaling - within 8, 7 and 2. Twice the widest, one row for all.
   */
  inkLevels: { paper: 16, ink: 16, red: 16 },
} as const;
