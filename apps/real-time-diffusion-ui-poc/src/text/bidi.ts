/**
 * Visual order of a line (UAX #9, through `bidi-js`): which logical ranges are
 * drawn where, so a run styled inside a Hebrew line lands at its visual place.
 */

import bidiFactory from 'bidi-js';

export type Direction = 'rtl' | 'ltr';

/** A logical range at one embedding level; the list is in visual order, left to right. */
export interface VisualRun {
  readonly start: number;
  /** Exclusive. */
  readonly end: number;
  /** Odd levels read right to left. */
  readonly level: number;
}

const bidi = bidiFactory();

/**
 * The visual runs of `text[start, end)` under the paragraph direction: maximal
 * same-level logical ranges, ordered as they sit left to right on the line.
 */
export function visualRuns(
  text: string,
  direction: Direction,
  start = 0,
  end = text.length
): readonly VisualRun[] {
  if (end <= start) return [];
  const levels = bidi.getEmbeddingLevels(text, direction);
  // The indices come back for the whole string; the line is its slice.
  const order = bidi.getReorderedIndices(text, levels, start, end - 1).slice(start, end);
  const runs: VisualRun[] = [];
  let run: { start: number; end: number; level: number } | null = null;
  for (const index of order) {
    const level = levels.levels[index] ?? 0;
    const rtl = level % 2 === 1;
    const continues =
      run !== null && run.level === level && (rtl ? index === run.start - 1 : index === run.end);
    if (run !== null && continues) {
      if (rtl) run.start = index;
      else run.end = index + 1;
    } else {
      if (run !== null) runs.push(run);
      run = { start: index, end: index + 1, level };
    }
  }
  if (run !== null) runs.push(run);
  return runs;
}
