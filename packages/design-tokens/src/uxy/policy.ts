/**
 * Counts the Uxy reels set: component policy and audit fixtures, not design values
 * (docs/DESIGN_TOKENS.md §5). Components and audits read these; nothing paints them.
 */
/**
 * The categorical series' slots, in order (docs/DESIGN_TOKENS.md §3, §5): at most eight series a
 * reader can tell apart at a glance; a ninth folds into "other". The slot contract the products
 * key their own categories against (`SeriesSlot`), and the count derive solves.
 */
export const SERIES_SLOTS = [1, 2, 3, 4, 5, 6, 7, 8] as const;
export type SeriesSlot = (typeof SERIES_SLOTS)[number];

/**
 * Taruu's hue families, in the canvas sheet's order (docs/DESIGN_TOKENS.md §11.6): the names
 * `color.family.<name>` is emitted under, and the contract the civic tables key their categories
 * and chapters against (`satisfies Record<…, Family>`). The Taruu seed's `series.families` lists
 * exactly these, in this order (palette.test.ts), so the seed and the type cannot drift.
 */
export const FAMILIES = [
  'red',
  'amber',
  'brown',
  'green',
  'vote',
  'teal',
  'blue',
  'purple',
  'magenta',
] as const;
export type Family = (typeof FAMILIES)[number];

export const UXY_POLICY = {
  /** Categorical series, each entity in its own slot, never cycled; a ninth folds into "other". Reel 39. */
  series: SERIES_SLOTS.length,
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
