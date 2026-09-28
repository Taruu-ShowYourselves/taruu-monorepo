/**
 * The national print run. The full agenda lives on /knesset; the front page
 * carries the hottest dozen - see the cap note on ConsensusDesk.
 */
export const KNESSET_PRINT_RUN = 12;

/**
 * The national desk's front page: its topics hottest first, cut to the print
 * run - or to `cap` where a surface holds fewer. Each reader brings its own heat
 * (the ranker's hotness where it has it, the source's otherwise); the order and
 * the cut are this one rule.
 */
export function printRun<T>(
  topics: readonly T[],
  heatOf: (topic: T) => number,
  cap: number = KNESSET_PRINT_RUN
): T[] {
  return [...topics]
    .sort((a, b) => heatOf(b) - heatOf(a))
    .slice(0, Math.min(cap, KNESSET_PRINT_RUN));
}
