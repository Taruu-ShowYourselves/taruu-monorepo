/**
 * The examples' cycle (board `Listen-B`): while the phrases are shown, the categories with
 * examples take the panel in turn. Pure: the island's timer asks which comes next.
 */
import type { CivicCategory } from '@sync/shared';
import type { ListenWord } from './listen-model';

/** How long each category holds the phrases' panel while they cycle (board `Listen-B`). */
export const CYCLE_MS = 3600;

/** The categories the cycle visits: those with examples to show, in the cloud's order. */
export const quotedOf = (words: readonly ListenWord[]): readonly CivicCategory[] =>
  words.filter((word) => (word.examples?.length ?? 0) > 0).map((word) => word.key);

/** The category the cycle shows after `current`, round the ring; the first when `current` is off it. */
export const nextQuoted = (
  quoted: readonly CivicCategory[],
  current: CivicCategory | null
): CivicCategory | null => {
  if (quoted.length === 0) return current;
  const at = current === null ? -1 : quoted.indexOf(current);
  return quoted[(at + 1) % quoted.length] ?? null;
};
