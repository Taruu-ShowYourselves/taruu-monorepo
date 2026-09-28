/**
 * The national print run. The full agenda lives on /knesset; the front page
 * carries the hottest dozen - see the cap note on ConsensusDesk.
 */
export const KNESSET_PRINT_RUN = 12;

/**
 * A national topic's heat: the ranker's editorial hotness where it ranked the
 * topic, the source's engagement otherwise.
 */
export const knessetHeat = (
  ranking: { readonly hotness: number } | undefined,
  sourceHeat: number
) => ranking?.hotness ?? sourceHeat;

/** How a reader tells its topics apart: their heat, and their id for a tie. */
export interface Ranked<T> {
  readonly heat: (topic: T) => number;
  readonly id: (topic: T) => string;
}

/**
 * The national desk's front page: its topics hottest first - a tie by id, so
 * every reader sets the same order whatever order it read them in - cut to the
 * print run, or to `cap` where a surface holds fewer.
 */
export function printRun<T>(
  topics: readonly T[],
  { heat, id }: Ranked<T>,
  cap: number = KNESSET_PRINT_RUN
): T[] {
  return [...topics]
    .sort((a, b) => heat(b) - heat(a) || (id(a) < id(b) ? -1 : id(a) > id(b) ? 1 : 0))
    .slice(0, Math.min(cap, KNESSET_PRINT_RUN));
}
