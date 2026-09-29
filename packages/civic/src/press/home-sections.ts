/**
 * The homepage's sections in flow, in reading order, by the names both faces
 * use (the pinned masthead is an overlay on both, not a section):
 * the readable site marks each section's root `[data-section]` from this
 * list, and the diffusion canvas composes its page from the same list and
 * keys its frames by it, so the two can be held to one census (parity, A7)
 * and cannot disagree about what the homepage is made of.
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
] as const;
export type HomeSection = (typeof HOME_SECTIONS)[number];

/** The site's attribute value for a section's root. */
export const homeSectionAttr = (section: HomeSection): HomeSection => section;

export const isHomeSection = (name: string): name is HomeSection =>
  (HOME_SECTIONS as readonly string[]).includes(name);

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
