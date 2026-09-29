import type { CivicBallot } from '@sync/civic/living-consensus/ballot';
import { composeBoard } from '@sync/civic/living-consensus/civic-votes';
import { CIVIC_VOTES_COPY } from '@sync/civic/press/CivicVotes.copy';
import { describe, expect, it } from 'vitest';
import type { Element } from '../../layout';
import { metaOf } from '../meta';
import { theme } from '../theme';
import { closingBoard } from './closing-board';

const t = theme('he', 0.7);
const copy = CIVIC_VOTES_COPY.he;
const NOW = Date.parse('2026-09-28T12:00:00Z');

const ballotAt = (id: string, endDate: string, participants = 0): CivicBallot => ({
  vote: {
    id,
    title: `שאלה ${id}`,
    municipality: 'רעננה',
    category: 'safety',
    heat: 3,
    participants,
    endDate,
  },
  openedAt: '2026-09-16T07:00:00Z',
  summary: null,
  options: [
    { id: 'o1', label: 'בעד' },
    { id: 'o2', label: 'נגד' },
    { id: 'o3', label: 'נמנע' },
  ],
  source: { comments: 6, reactions: 59, posts: 1, url: null, observedAt: '2026-09-27T12:00:00Z' },
});

const today = ballotAt('a', '2026-09-28T20:00:00Z');
const week = ballotAt('b', '2026-10-02T07:00:00Z');
const later = ballotAt('c', '2026-11-02T07:00:00Z');

const flatten = (element: Element): Element[] =>
  element.kind === 'box' ? [element, ...element.children.flatMap(flatten)] : [element];
const choicesIn = (element: Element) =>
  flatten(element).filter((e) => metaOf(e)?.role === 'choice');
const fillsIn = (element: Element) =>
  flatten(element).flatMap((e) => {
    const m = metaOf(e);
    return m?.role === 'fill' ? [m.ink] : [];
  });

const props = {
  id: 'local:closing',
  copy,
  locale: 'he',
  now: NOW,
  wide: { time: 90, answers: 140, answersGrow: 0.8 },
} as const;

describe('the closing board', () => {
  it("sets a band per horizon in the board's order, today's in the red, each row's answers scoped to its topic", () => {
    const board = closingBoard(t, composeBoard([later, week, today], NOW), props);
    const ids = choicesIn(board).map((c) => c.id);
    expect(ids.filter((id) => id?.endsWith(':title'))).toEqual([
      'local:closing:a:title',
      'local:closing:b:title',
      'local:closing:c:title',
    ]);
    expect(ids.filter((id) => id?.startsWith('local:closing:a:answer:'))).toEqual([
      'local:closing:a:answer:o1',
      'local:closing:a:answer:o2',
      'local:closing:a:answer:o3',
    ]);
    // Today's band and its digit cells in the red; the other bands' in the ink.
    const inks = fillsIn(board);
    expect(inks.slice(0, 3)).toEqual(['red', 'red', 'red']);
    expect(inks.slice(3)).not.toContain('red');
  });

  it('is neutral: the answers given elsewhere change nothing on the board', () => {
    const quiet = closingBoard(t, composeBoard([today, week], NOW), props);
    const busy = closingBoard(
      t,
      composeBoard(
        [ballotAt('a', today.vote.endDate, 40), ballotAt('b', week.vote.endDate, 3)],
        NOW
      ),
      props
    );
    expect(JSON.stringify(busy)).toBe(JSON.stringify(quiet));
  });

  it('prints the empty line when nothing closes, and the narrow layout without the columns', () => {
    const empty = closingBoard(t, composeBoard([], NOW), props);
    expect(flatten(empty).some((e) => e.kind === 'text')).toBe(true);
    const narrow = closingBoard(t, composeBoard([today], NOW), { ...props, wide: null });
    expect(choicesIn(narrow)).toHaveLength(
      choicesIn(closingBoard(t, composeBoard([today], NOW), props)).length
    );
    expect(narrow).toMatchSnapshot();
  });
});
