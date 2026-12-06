import { describe, expect, it } from 'vitest';
import { breakdownOf, DIMENSIONS, isBreakdownReading } from './breakdown';
import {
  DEMO_BOOTH,
  DEMO_BOOTH_PACE,
  DEMO_RESIDENTS,
  demoBallotAt,
  demoReadingAt,
  isDemoBoothId,
  leanAt,
  type DemoBoothVote,
} from './demo-booth';
import { SPOTLIGHT } from './params';
import { tallyOf } from './tally';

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

describe('the demo spotlight (docs/HOME_SPOTLIGHT.md §3.10)', () => {
  it('holds enough votes that both sides of the cascade print', () => {
    expect(DEMO_BOOTH.length).toBeGreaterThanOrEqual(2 * SPOTLIGHT.reach + 1);
    expect(new Set(DEMO_BOOTH.map((vote) => vote.id)).size).toBe(DEMO_BOOTH.length);
  });

  it('knows its own votes and no other', () => {
    for (const vote of DEMO_BOOTH) expect(isDemoBoothId(vote.id)).toBe(true);
    expect(isDemoBoothId('9fbe9d65-f059-4584-a4f6-0754a22d145a')).toBe(false);
  });

  it("gives every dimension's value its group, the shares of each summing to 1", () => {
    for (const dimension of DIMENSIONS) {
      const groups = DEMO_RESIDENTS[dimension.id];
      expect(groups).toHaveLength(dimension.values.length);
      expect(groups.reduce((sum, group) => sum + group.share, 0)).toBeCloseTo(1, 10);
    }
  });
});

describe('demoReadingAt (S5 on the demo)', () => {
  const opening = (vote: DemoBoothVote) => tallyOf(vote.options);

  it('is a reading: every released count at least the floor, in its steps', () => {
    for (const vote of DEMO_BOOTH) {
      const reading = demoReadingAt(vote, opening(vote));
      expect(isBreakdownReading(reading)).toBe(true);
      expect(reading.floor).toBe(DEMO_BOOTH_PACE.floor);
      expect(reading.ballots).toBe(opening(vote).total);
      for (const cell of reading.cells) expect(cell.released % reading.floor).toBe(0);
    }
  });

  it("never releases more of an option's answers in a dimension than it holds", () => {
    for (const vote of DEMO_BOOTH) {
      const tally = opening(vote);
      const reading = demoReadingAt(vote, tally);
      for (const dimension of DIMENSIONS) {
        for (const segment of tally.segments) {
          const released = reading.cells
            .filter((cell) => cell.dimension === dimension.id && cell.optionId === segment.id)
            .reduce((sum, cell) => sum + cell.released, 0);
          expect(released).toBeLessThanOrEqual(segment.votes);
        }
      }
    }
  });

  it('prints some groups and withholds others from the moment each vote opens', () => {
    for (const vote of DEMO_BOOTH) {
      const rows = breakdownOf(demoReadingAt(vote, opening(vote)), vote.options).flatMap(
        (table) => table.rows
      );
      expect(rows.some((row) => row.split !== null)).toBe(true);
      expect(rows.some((row) => row.split === null)).toBe(true);
    }
  });

  it('rises with the tally and never falls, the same every time', () => {
    const [vote] = DEMO_BOOTH;
    const grown = new Map(vote.options.map((option) => [option.id, option.votes * 2] as const));
    const before = demoReadingAt(vote, opening(vote));
    const after = demoReadingAt(vote, tallyOf(vote.options, grown));
    for (const cell of before.cells) {
      const later = after.cells.find(
        (each) =>
          each.dimension === cell.dimension &&
          each.value === cell.value &&
          each.optionId === cell.optionId
      );
      expect(later?.released ?? 0).toBeGreaterThanOrEqual(cell.released);
    }
    expect(demoReadingAt(vote, opening(vote))).toEqual(before);
  });

  it('releases nothing while a vote has no answers', () => {
    const [vote] = DEMO_BOOTH;
    const none = tallyOf(vote.options.map((option) => ({ ...option, votes: 0 })));
    expect(demoReadingAt(vote, none).cells).toEqual([]);
  });
});
