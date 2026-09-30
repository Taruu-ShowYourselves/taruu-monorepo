import { describe, expect, it } from 'vitest';
import { groupDelayMs, instrument, shimmers, strokeGroup } from './ledger-marks';

describe('the ledger shimmer', () => {
  it("delays each stroke by the site's nth-child cascade, the last matching rule winning", () => {
    // The first ten dots: nth-child 1..10.
    const dots = Array.from({ length: 10 }, (_, index) => groupDelayMs(strokeGroup('dots', index)));
    expect(dots).toEqual([0, 700, 1500, 700, 2200, 1500, 0, 700, 1500, 2200]);
    // The tally has the 2n rule alone.
    const tally = Array.from({ length: 6 }, (_, index) =>
      groupDelayMs(strokeGroup('tally', index))
    );
    expect(tally).toEqual([0, 700, 0, 700, 0, 700]);
    expect(strokeGroup('bars', 1)).toBe(0);
  });

  it('shimmers the dots, the hatch and the tally, whose strokes it draws in order among one set of siblings', () => {
    expect(
      (['bars', 'dots', 'tally', 'ring', 'trace', 'hatch', 'plate'] as const).filter(shimmers)
    ).toEqual(['dots', 'tally', 'hatch']);
    expect(instrument('dots', 267)).toHaveLength(18);
  });
});
