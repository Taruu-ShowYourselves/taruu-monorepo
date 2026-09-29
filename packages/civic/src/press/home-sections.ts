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
