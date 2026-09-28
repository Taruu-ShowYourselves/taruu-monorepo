import { describe, expect, it } from 'vitest';
import type { CivicCategory } from '@sync/shared';
import type { CivicBallot } from './ballot';
import {
  composeAgenda,
  composeBoard,
  composeDocket,
  composeDuel,
  composeHeadlines,
  composeQueue,
  nextUnanswered,
  concernsOf,
  rankBallots,
  searchBallots,
} from './civic-votes';

const NOW = Date.parse('2026-09-28T00:00:00.000Z');
const HOUR = 3_600_000;

const ballot = (
  id: string,
  hours: number,
  heat = 10,
  category: CivicCategory | null = 'traffic',
  title = `נושא ${id}`
): CivicBallot => ({
  vote: {
    id,
    title,
    municipality: 'רעננה',
    category,
    heat,
    participants: 0,
    endDate: new Date(NOW + hours * HOUR).toISOString(),
  },
  openedAt: null,
  summary: null,
  options: [
    { id: `${id}-a`, label: 'בעד' },
    { id: `${id}-b`, label: 'נגד' },
  ],
  source: null,
});

describe('civic votes compositions', () => {
  it('never offers a topic whose deadline passed', () => {
    const ranked = rankBallots([ballot('gone', -1, 100), ballot('open', 5)], NOW);
    expect(ranked.map((entry) => entry.vote.id)).toEqual(['open']);
  });

  it('runs the queue in pressure order and counts the rest', () => {
    const many = Array.from({ length: 20 }, (_, i) => ballot(`v${i}`, 100 + i, i));
    const { queue, total } = composeQueue(many, NOW);
    expect(total).toBe(20);
    expect(queue).toHaveLength(12);
    expect(queue[0]?.vote.id).toBe('v19');
  });

  it('sets the board by deadline, grouped by horizon, with the overflow counted', () => {
    const board = composeBoard(
      [ballot('week', 50), ballot('soon', 2), ballot('later', 400), ballot('sooner', 1)],
      NOW
    );
    expect(board.map((group) => [group.horizon, group.rows.map((row) => row.vote.id)])).toEqual([
      ['today', ['sooner', 'soon']],
      ['week', ['week']],
      ['later', ['later']],
    ]);
  });

  it('lists concerns by open count and builds the docket from the selection', () => {
    const town = [
      ballot('a', 10, 5, 'education'),
      ballot('b', 10, 50, 'traffic'),
      ballot('c', 10, 9, 'education'),
    ];
    expect(concernsOf(town, NOW)).toEqual([
      { category: 'education', open: 2 },
      { category: 'traffic', open: 1 },
    ]);
    expect(composeDocket(town, ['education'], NOW).map((entry) => entry.vote.id)).toEqual([
      'c',
      'a',
    ]);
    expect(composeDocket(town, [], NOW)).toHaveLength(3);
  });

  it('scouts by every word, ignoring niqqud and case', () => {
    const town = [
      ballot('a', 10, 1, 'traffic', 'חניה בשכונה'),
      ballot('b', 10, 1, 'traffic', 'גן ילדים'),
    ];
    expect(searchBallots(town, 'חֲנִיָּה', NOW).map((entry) => entry.vote.id)).toEqual(['a']);
    expect(searchBallots(town, '   ', NOW)).toEqual([]);
  });

  it('fills the headline tiers in running order', () => {
    const many = Array.from({ length: 12 }, (_, i) => ballot(`v${i}`, 100, i));
    const front = composeHeadlines(many, NOW);
    expect(front.lead.map((entry) => entry.vote.id)).toEqual(['v11']);
    expect(front.features).toHaveLength(2);
    expect(front.briefs).toHaveLength(6);
    expect(front.more).toBe(3);
  });

  it('keeps each topic’s options in the order they arrived (neutrality)', () => {
    const swapped: CivicBallot = {
      ...ballot('x', 5),
      options: [...ballot('x', 5).options].reverse(),
    };
    const [printed] = composeQueue([swapped], NOW).queue;
    expect(printed?.options.map((option) => option.id)).toEqual(['x-b', 'x-a']);
  });

  it('sets the agenda by open count per category, unclassified last', () => {
    const town = [
      ballot('a', 10, 5, 'education'),
      ballot('b', 10, 50, 'traffic'),
      ballot('c', 10, 9, 'education'),
      ballot('d', 10, 99, null),
    ];
    const agenda = composeAgenda(town, NOW);
    expect(
      agenda.map((chapter) => [
        chapter.number,
        chapter.category,
        chapter.items.map((item) => item.vote.id),
      ])
    ).toEqual([
      [1, 'education', ['c', 'a']],
      [2, 'traffic', ['b']],
      [3, null, ['d']],
    ]);
  });

  it('moves on to the next unanswered question, never back', () => {
    const queue = ['a', 'b', 'c', 'd'].map((id) => ballot(id, 10));
    expect(nextUnanswered(queue, 0, new Set(['a', 'b']))).toBe(2);
    expect(nextUnanswered(queue, 2, new Set(['a', 'c', 'd']))).toBe(-1);
    expect(nextUnanswered(queue, 3, new Set())).toBe(-1);
  });
});

describe('composeDuel', () => {
  const ranked = ['a', 'b', 'c', 'd'].map((id, at) => ballot(id, at + 1));
  const ids = (duel: { pair: readonly CivicBallot[] }) => duel.pair.map((b) => b.vote.id);
  const none = new Set<string>();

  it('pairs the two most pressing open topics', () => {
    const duel = composeDuel(ranked, none, none, 0);
    expect(ids(duel)).toEqual(['a', 'b']);
    expect(duel.left).toBe(4);
  });

  it('skips answered and set-aside topics; set-aside ones still count as left', () => {
    const duel = composeDuel(ranked, new Set(['a']), new Set(['b']), 0);
    expect(ids(duel)).toEqual(['c', 'd']);
    expect(duel.left).toBe(3);
  });

  it('alternates sides by round', () => {
    expect(ids(composeDuel(ranked, none, none, 1))).toEqual(['b', 'a']);
  });

  it('narrows to one, then ends the pass while set-aside topics wait', () => {
    expect(ids(composeDuel(ranked, new Set(['a', 'b']), new Set(['c']), 0))).toEqual(['d']);
    expect(composeDuel(ranked, new Set(['a']), new Set(['b', 'c', 'd']), 0)).toEqual({
      pair: [],
      left: 3,
    });
    expect(composeDuel(ranked, new Set(['a', 'b', 'c', 'd']), none, 0)).toEqual({ pair: [], left: 0 });
  });
});
