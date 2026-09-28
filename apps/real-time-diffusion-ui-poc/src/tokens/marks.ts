/**
 * The ten neutral answer marks, named by authoring index
 * (docs/CIVIC_VOTES_SECTION.md §3, docs/ZERO_DOM.md §5; the shapes bench7
 * measured). Reserved for answers: a mark names a slot, never a link.
 */
export const ANSWER_SYMBOLS = [
  'circle',
  'triangle',
  'diamond',
  'hexagon',
  'double-bar',
  'semicircle',
  'three-dots',
  'wave',
  'vertical-bars',
  'lens',
] as const;

export type AnswerSymbol = (typeof ANSWER_SYMBOLS)[number];

/**
 * A mark's stroke over its side: bench7 "big", where all ten marks classify
 * as themselves across eight noise phases.
 */
export const MARK_STROKE = 0.1;
