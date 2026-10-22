/**
 * Every section a home page marks, by the names both faces use (the pinned
 * masthead is an overlay on both, not a section): the readable site marks
 * each section's root `[data-section]` with its name, and the diffusion
 * canvas keys its frames by it, so the two can be held to one census
 * (parity, A7). Which sections a page prints, and in what order, is its
 * running order's (`sectionsOf`, home-running-order.ts).
 */
export const SECTION_NAMES = [
  'opening',
  'consensus-desk',
  'locality-desk',
  'knesset-desk',
  'join',
  'claim',
  'map-desk',
  'national-board',
  'colophon',
] as const;
export type HomeSection = (typeof SECTION_NAMES)[number];

/**
 * The canvas's homepage (docs/RTD_ENGINES.md §4): the sections it composes,
 * in reading order. The readable home prints its running order
 * (`RUNNING_ORDERS.home`); A7 holds the canvas's page to the census the
 * readable home marks, so where the two differ it says so.
 */
export const HOME_SECTIONS = [
  'opening',
  'consensus-desk',
  'locality-desk',
  'knesset-desk',
  'join',
  'claim',
  'map-desk',
  'colophon',
] as const satisfies readonly HomeSection[];

/** The site's attribute value for a section's root. */
export const homeSectionAttr = (section: HomeSection): HomeSection => section;

export const isHomeSection = (name: string): name is HomeSection =>
  (SECTION_NAMES as readonly string[]).includes(name);

/**
 * The desks' tab block (`DeskTabs`): the site prints the town's desk and the
 * Knesset's as two tabs of one section - the block's root marked
 * `consensus-desk`, the national panel marked `knesset-desk` and inert until
 * chosen - and names the busiest scope's desk when the reader has no town.
 * The canvas prints each desk as its own sheet, the town's only once the
 * reader has a town. A census matches the block with the canvas sheet of the
 * tab the site has active and folds the other tab away.
 */
export const DESK_TABS = {
  block: 'consensus-desk',
  panels: { local: 'consensus-desk', national: 'knesset-desk' },
} as const satisfies {
  readonly block: HomeSection;
  readonly panels: Readonly<Record<'local' | 'national', HomeSection>>;
};
export type DeskTab = keyof typeof DESK_TABS.panels;
