/**
 * Length tokens as script reads them (docs/DESIGN_TOKENS.md §4): resolved by the page, the way
 * `durationOf` reads the motion tokens, for the few APIs that take a number of pixels (a floating
 * menu's offset and its distance from the screen's edge). Script never hand-sets a length; it
 * reads the token that names it.
 */

/** The space tokens script reads. */
export const SPACE_LENGTH = {
  /** Between a control and what it opens. */
  near: '--uxy-space-near',
  /** A floating surface's least distance from the screen's edge. */
  edge: '--uxy-space-4',
} as const;

export type SpaceLengthToken = (typeof SPACE_LENGTH)[keyof typeof SPACE_LENGTH];

/** A CSS length as written ('0.25rem', '16px', '0') in px, at the root's font size; else 0. */
export function parseLength(value: string, rootPx: number): number {
  const written = value.trim();
  const amount = parseFloat(written);
  if (!Number.isFinite(amount) || amount < 0) return 0;
  return written.endsWith('rem') ? amount * rootPx : amount;
}

/** A length token in px as the page resolves it at `element`. */
export const lengthOf = (element: Element, name: SpaceLengthToken): number =>
  parseLength(
    getComputedStyle(element).getPropertyValue(name),
    parseFloat(getComputedStyle(element.ownerDocument.documentElement).fontSize) || 0
  );
