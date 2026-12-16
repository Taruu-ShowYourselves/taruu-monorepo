/**
 * Counts the Uxy reels set: component policy and audit fixtures, not design values
 * (docs/DESIGN_TOKENS.md §5). Components and audits read these; nothing paints them.
 */
export const UXY_POLICY = {
  /** ≤ this many fixed options are shown whole (radio rows, segments); more may fold into a select. Reel 18. */
  choicesShownWhole: 4,
  /** A list returned to for one item is paged at this size: `?page=N`, "1–50 of 2,431". Reel 21. */
  pageSize: 50,
  /** A "Recent" section shows this many and links to the whole. Reel 21. */
  recentCount: 6,
  /** Action buttons per row; the row itself opens the rest. Reel 01. */
  actionsPerRow: 1,
  /** Loud (primary) actions per screen; the rest in quiet colours. Reel 17. */
  primaryPerScreen: 1,
  /** Actions shown; the rest one step away. Reel 35. */
  actionsShown: 4,
  /** Ways back per screen: in the action row or in the head, never both. Reel 30. */
  waysBackPerScreen: 1,
  /** Accents, each with one meaning. Reel 39. */
  accents: 1,
  /** Figures on one edge from which they form a column (end-aligned, one precision, tabular). Reels 02, 30. */
  figureColumnFrom: 3,
  /** Type sizes per screen, each with a role. Reel 17. */
  typeSizesPerScreen: 3,
  /** Settings rows past which they are grouped under titles. Reel 10. */
  settingsGroupFrom: 5,
  /** Audit fixture: every word grows by this for translation. Reel 11. */
  translationGrowth: 1.7,
  /** Audit fixture: OS text scale nothing may be clipped at. Reels 11, 41. */
  textScale: 2,
  /** A list name is cut in the middle when it parts from its nearest neighbour after this share of its length. Reel 23. */
  middleCutFrom: 0.5,
  /** Widths every list and figure is checked at, in CSS px. Reels 06, 09, 22. */
  checkWidths: [360, 390, 1440],
} as const;

export type UxyPolicy = typeof UXY_POLICY;
