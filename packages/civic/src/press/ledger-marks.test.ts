import { describe, expect, it } from 'vitest';
import {
  BREATHE,
  breathes,
  cascadeDelayMs,
  cascadeOf,
  instrument,
  shimmers,
  SHIMMER,
  strokeGroup,
  type LedgerMarkKind,
} from './ledger-marks';

const delays = (kind: LedgerMarkKind, count: number) =>
  Array.from({ length: count }, (_, index) =>
    cascadeDelayMs(cascadeOf(kind) ?? [], strokeGroup(kind, index))
  );

describe('the ledger marks in motion', () => {
  it("delays each shimmering stroke by the site's nth-child cascade, the last matching rule winning", () => {
    // The first ten dots: nth-child 1..10.
    expect(delays('dots', 10)).toEqual([0, 700, 1500, 700, 2200, 1500, 0, 700, 1500, 2200]);
    // The tally has the 2n rule alone.
    expect(delays('tally', 6)).toEqual([0, 700, 0, 700, 0, 700]);
  });

  it('delays each of the seven bars by the breath\'s own cascade', () => {
    expect(delays('bars', 7)).toEqual([0, 450, 900, 450, 1400, 900, 0]);
    expect(instrument('bars', 267)).toHaveLength(7);
  });

  it('shimmers the dots, the hatch and the tally, breathes the bars, and times no other kind apart', () => {
    const kinds = ['bars', 'dots', 'tally', 'ring', 'trace', 'hatch', 'plate'] as const;
    expect(kinds.filter(shimmers)).toEqual(['dots', 'tally', 'hatch']);
    expect(kinds.filter(breathes)).toEqual(['bars']);
    expect(kinds.filter((kind) => cascadeOf(kind) === null)).toEqual(['ring', 'trace', 'plate']);
    expect(cascadeOf('dots')).toBe(SHIMMER.cascade);
    expect(cascadeOf('bars')).toBe(BREATHE.cascade);
    expect(strokeGroup('ring', 1)).toBe(0);
    expect(instrument('dots', 267)).toHaveLength(18);
  });
});
