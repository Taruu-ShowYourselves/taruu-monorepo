import { describe, expect, it } from 'vitest';
import {
  reconcileCounts,
  sharesOfCounts,
  tallyOf,
  toTallyChange,
  wholePercentsOf,
  type TallyOption,
} from './tally';

const AT = '2026-10-23T08:00:00.000Z';

const option = (id: string, label: string, votes: number, createdAt = AT): TallyOption => ({
  id,
  label,
  votes,
  createdAt,
});

/** A default-table ballot, handed over in a scrambled order. */
const ballot = (forVotes: number, againstVotes: number, abstain: number) => [
  option('abstain', 'נמנע', abstain),
  option('against', 'נגד', againstVotes),
  option('for', 'בעד', forVotes),
];

describe('tallyOf (L1)', () => {
  it('prints every option in authoring order, whatever order the read hands over', () => {
    const tally = tallyOf(ballot(3, 1, 0));
    expect(tally.segments.map((segment) => segment.label)).toEqual(['בעד', 'נגד', 'נמנע']);
    expect(tally.segments.map((segment) => segment.position)).toEqual([0, 1, 2]);
    expect(tally.total).toBe(4);
    expect(tally.segments.map((segment) => segment.share)).toEqual([0.75, 0.25, 0]);
  });

  it('prints no split while there are no answers, never an even one', () => {
    const tally = tallyOf(ballot(0, 0, 0));
    expect(tally.total).toBe(0);
    expect(tally.segments.every((segment) => segment.share === 0 && segment.percent === 0)).toBe(
      true
    );
  });

  it('prints every option of a ballot outside the default table', () => {
    const tally = tallyOf([
      option('b', 'גינה', 2, '2026-10-23T08:00:02.000Z'),
      option('a', 'חניון', 1, '2026-10-23T08:00:01.000Z'),
      option('c', 'ספרייה', 1, '2026-10-23T08:00:03.000Z'),
    ]);
    expect(tally.segments.map((segment) => segment.label)).toEqual(['חניון', 'גינה', 'ספרייה']);
    expect(tally.segments.map((segment) => segment.percent)).toEqual([25, 50, 25]);
  });

  it('takes the larger of the read and the stream for each option', () => {
    const tally = tallyOf(
      ballot(3, 1, 0),
      new Map([
        ['for', 2],
        ['against', 4],
      ])
    );
    expect(tally.segments.map((segment) => segment.votes)).toEqual([3, 4, 0]);
    expect(tally.total).toBe(7);
  });
});

describe('neutrality (L2)', () => {
  it('flipping which option leads changes only the counts, shares and percents', () => {
    const shape = (forVotes: number, againstVotes: number) =>
      tallyOf(ballot(forVotes, againstVotes, 1)).segments.map(({ id, label, position }) => ({
        id,
        label,
        position,
      }));
    expect(shape(9, 2)).toEqual(shape(2, 9));
  });
});

describe('wholePercentsOf', () => {
  it('sums to exactly 100 where rounding each share would not', () => {
    expect(wholePercentsOf([1, 1, 1])).toEqual([34, 33, 33]);
    expect(wholePercentsOf([2, 2, 2, 1])).toEqual([29, 29, 28, 14]);
    for (const counts of [
      [1, 1, 1],
      [5, 3, 2],
      [7, 0, 6],
      [1, 2, 3, 4, 5],
    ]) {
      expect(wholePercentsOf(counts).reduce((total, value) => total + value, 0)).toBe(100);
    }
  });

  it('is all 0 when nothing was counted', () => {
    expect(wholePercentsOf([0, 0])).toEqual([0, 0]);
    expect(sharesOfCounts([0, 0])).toEqual([0, 0]);
  });
});

describe('reconcile (L5)', () => {
  it('keeps a change that landed before the snapshot, whichever arrives last', () => {
    const changeFirst = reconcileCounts(new Map([['for', 5]]), [['for', 4]]);
    const snapshotFirst = reconcileCounts(new Map([['for', 4]]), [['for', 5]]);
    expect(changeFirst.get('for')).toBe(5);
    expect(snapshotFirst.get('for')).toBe(5);
  });

  it('adds options it had not held', () => {
    expect([...reconcileCounts(new Map(), [['against', 2]])]).toEqual([['against', 2]]);
  });
});

describe('toTallyChange', () => {
  it('reads a counter that moved as a count', () => {
    expect(
      toTallyChange({ eventType: 'UPDATE', new: { id: 'for', vote_id: 'v', votes: 6 } })
    ).toEqual({ kind: 'count', voteId: 'v', optionId: 'for', votes: 6 });
  });

  it('reads an added option as a membership change that moves no bar', () => {
    expect(
      toTallyChange({ eventType: 'INSERT', new: { id: 'new', vote_id: 'v', votes: 0 } })
    ).toEqual({ kind: 'membership', voteId: 'v' });
  });

  it('drops what is not a vote option change', () => {
    expect(toTallyChange({ eventType: 'DELETE', new: {} })).toBeNull();
    expect(toTallyChange({ eventType: 'UPDATE', new: { vote_id: 'v', votes: 'six' } })).toBeNull();
    expect(toTallyChange({ eventType: 'UPDATE', new: null })).toBeNull();
  });
});
