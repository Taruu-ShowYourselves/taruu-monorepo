/**
 * The desk's one presentation rule for options (docs/HOME_VOTE_DESK.md §2):
 * which palette key an option prints in, and the order the chamber and every
 * bar lay them in. The house options are for, against, abstain
 * (`DEFAULT_BALLOT_OPTIONS`): for at the start, against at the end, and any
 * further option between them, in the abstain tone. The colours live in
 * VoteDesk.module.css.
 */
export type OptionTone = 'for' | 'against' | 'abstain';

export const toneOf = (position: number): OptionTone =>
  position === 0 ? 'for' : position === 1 ? 'against' : 'abstain';

/** Positions in print order: the first option, the ones between, then the second. */
export const printOrderOf = (count: number): number[] => [
  ...(count > 0 ? [0] : []),
  ...Array.from({ length: Math.max(0, count - 2) }, (_, at) => at + 2),
  ...(count > 1 ? [1] : []),
];

/** Items carrying a `position`, in print order. */
export const inPrintOrder = <T extends { readonly position: number }>(items: readonly T[]): T[] =>
  printOrderOf(items.length).flatMap((position) =>
    items.filter((item) => item.position === position)
  );
