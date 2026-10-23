import { describe, expect, it } from 'vitest';
import { DEMO_BOOTH, DEMO_BOOTH_PACE, demoBallotAt, leanAt } from './demo-booth';

describe('the demo booth', () => {
  it('invents its topics: no id can be mistaken for a ballot', () => {
    for (const vote of DEMO_BOOTH) {
      expect(vote.id.startsWith('demo-')).toBe(true);
      for (const option of vote.options) expect(option.id.startsWith(vote.id)).toBe(true);
    }
  });

  it('leans with shares that stay non-negative and sum to 1 through the whole swing', () => {
    DEMO_BOOTH.forEach((vote, index) => {
      for (let tick = 0; tick < DEMO_BOOTH_PACE.periodTicks; tick += 7) {
        const lean = leanAt(vote, index, tick);
        expect(lean.every((share) => share >= 0)).toBe(true);
        expect(lean.reduce((sum, share) => sum + share, 0)).toBeCloseTo(1, 10);
      }
    });
  });

  it('casts round the boxes, each ballot into its own box, the same way every run', () => {
    const run = Array.from({ length: DEMO_BOOTH.length * 4 }, (_, tick) => demoBallotAt(tick));
    run.forEach(({ voteId, optionId }, tick) => {
      const vote = DEMO_BOOTH[tick % DEMO_BOOTH.length];
      expect(voteId).toBe(vote.id);
      expect(vote.options.map((option) => option.id)).toContain(optionId);
    });
    expect(Array.from({ length: run.length }, (_, tick) => demoBallotAt(tick))).toEqual(run);
  });

  it('swings the split both ways over a period', () => {
    const vote = DEMO_BOOTH[0];
    const forShares = Array.from(
      { length: DEMO_BOOTH_PACE.periodTicks },
      (_, tick) => leanAt(vote, 0, tick)[0]
    );
    expect(Math.max(...forShares) - Math.min(...forShares)).toBeGreaterThan(DEMO_BOOTH_PACE.swing);
  });
});
