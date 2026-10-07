import { describe, expect, it } from 'vitest';
import {
  composeRecord,
  isUnanswered,
  recordStateOf,
  sharesOf,
  type ClosedBallot,
  type RecordFacts,
} from './closed';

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
    expect(ballot.results.map((result) => result.label)).toEqual(['o0', 'o1']);
    expect(sharesOf(ballot)).toEqual([0.1, 0.9]);
  });

  it('never divides by zero for a ballot nobody answered', () => {
    const empty = closed('z', 1);
    expect(isUnanswered(empty)).toBe(true);
    expect(sharesOf(empty)).toEqual([0, 0]);
  });
});

describe('the record state of a vote', () => {
  const NOW = Date.UTC(2026, 9, 8);
  const vote = (over: Partial<RecordFacts>): RecordFacts => ({
    status: 'ended',
    endsAt: new Date(Date.UTC(2026, 8, 25)).toISOString(),
    participants: 0,
    tallies: [0, 0, 0],
    resolution: null,
    ...over,
  });
  const future = new Date(Date.UTC(2026, 9, 20)).toISOString();

  it('an active vote before its close is open', () => {
    expect(recordStateOf(vote({ status: 'active', endsAt: future }), NOW)).toBe('open');
    expect(recordStateOf(vote({ status: 'active', endsAt: null }), NOW)).toBe('open');
  });

  it('an active vote past its close, before the sweep, is being counted', () => {
    expect(recordStateOf(vote({ status: 'active' }), NOW)).toBe('counting');
  });

  it('a vote being resolved is being counted', () => {
    const answered = { participants: 3, tallies: [2, 1, 0] };
    expect(recordStateOf(vote({ status: 'resolving', ...answered }), NOW)).toBe('counting');
    expect(recordStateOf(vote({ resolution: 'pending', ...answered }), NOW)).toBe('counting');
  });

  it('a closed vote nobody answered is unanswered, whatever its resolution', () => {
    expect(recordStateOf(vote({}), NOW)).toBe('unanswered');
    expect(recordStateOf(vote({ status: 'resolved', resolution: 'resolved' }), NOW)).toBe(
      'unanswered'
    );
    expect(recordStateOf(vote({ status: 'failed' }), NOW)).toBe('unanswered');
  });

  it('answers without a finished resolution are a tally, never a decision', () => {
    expect(recordStateOf(vote({ participants: 7, tallies: [5, 2, 0] }), NOW)).toBe('tallied');
  });

  it('a finished resolution with one leader is decided', () => {
    const facts = { participants: 7, tallies: [5, 2, 0], resolution: 'resolved' };
    expect(recordStateOf(vote({ status: 'resolved', ...facts }), NOW)).toBe('decided');
  });

  it('equal leaders are a tie, resolved or not', () => {
    expect(recordStateOf(vote({ participants: 6, tallies: [3, 3, 0] }), NOW)).toBe('tied');
    const resolved = {
      status: 'resolved',
      resolution: 'resolved',
      participants: 6,
      tallies: [3, 3, 0],
    };
    expect(recordStateOf(vote(resolved), NOW)).toBe('tied');
  });

  it('a vote in review is not on the public record', () => {
    expect(recordStateOf(vote({ status: 'in_review' }), NOW)).toBeNull();
    expect(recordStateOf(vote({ status: 'draft' }), NOW)).toBeNull();
  });
});
