import { describe, expect, it } from 'vitest';
import { composeRecord, isUnanswered, sharesOf, type ClosedBallot } from './closed';

const closed = (id: string, day: number, votes: readonly number[] = [0, 0]): ClosedBallot => ({
  id,
  title: `נושא ${id}`,
  scope: 'רעננה',
  category: null,
  openedAt: null,
  closedAt: new Date(Date.UTC(2026, 8, day)).toISOString(),
  participants: votes.reduce((sum, count) => sum + count, 0),
  results: votes.map((count, index) => ({
    id: `${id}-${index}`,
    label: `o${index}`,
    votes: count,
  })),
});

describe('closed-ballot record', () => {
  it('counts closures and the ones nobody answered, latest first', () => {
    const record = composeRecord([closed('a', 3), closed('b', 9, [4, 1]), closed('c', 5)]);
    expect(record.closed).toBe(3);
    expect(record.unanswered).toBe(2);
    expect(record.recent.map((ballot) => ballot.id)).toEqual(['b', 'c', 'a']);
  });

  it('keeps results in authoring order, whoever leads (neutrality)', () => {
    const [ballot] = composeRecord([closed('x', 1, [1, 9])]).recent;
    expect(ballot?.results.map((result) => result.label)).toEqual(['o0', 'o1']);
    expect(sharesOf(ballot!)).toEqual([0.1, 0.9]);
  });

  it('never divides by zero for a ballot nobody answered', () => {
    const empty = closed('z', 1);
    expect(isUnanswered(empty)).toBe(true);
    expect(sharesOf(empty)).toEqual([0, 0]);
  });
});
