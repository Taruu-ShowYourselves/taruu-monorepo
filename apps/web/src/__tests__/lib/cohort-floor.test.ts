/**
 * The cohort floor (lib/stats.ts): a head-count under it is withheld, and so
 * is any sum that holds one, since the sum less its printed parts gives the
 * withheld part back. A vote's ballot count is such a head-count: ballots are
 * UNIQUE(user_id, vote_id).
 */

import { describe, expect, it } from 'vitest';
import { MUNICIPALITY_MIN_COHORT, printableCount, printableSum } from '@/lib/stats';

const floor = MUNICIPALITY_MIN_COHORT;

describe('printableCount', () => {
  it('prints an honest zero', () => {
    expect(printableCount(0)).toBe(true);
  });

  it('withholds every count from one to just under the floor', () => {
    for (let n = 1; n < floor; n += 1) expect(printableCount(n)).toBe(false);
  });

  it('prints the floor and above', () => {
    expect(printableCount(floor)).toBe(true);
    expect(printableCount(floor + 10)).toBe(true);
  });
});

describe('printableSum', () => {
  it('prints a sum whose parts all print', () => {
    expect(printableSum([0, floor, floor + 3])).toBe(2 * floor + 3);
  });

  it('prints zero for no parts or only zeros', () => {
    expect(printableSum([])).toBe(0);
    expect(printableSum([0, 0])).toBe(0);
  });

  it('withholds a sum that holds a part under the floor, however large the sum', () => {
    expect(printableSum([floor * 20, 1])).toBeNull();
  });

  it('withholds a sum under the floor', () => {
    expect(printableSum([1, 1])).toBeNull();
  });
});
