import type { CivicBallot } from '@sync/civic/living-consensus/ballot';
import type { ClosedRecord } from '@sync/civic/living-consensus/closed';
import { CIVIC_VOTES_COPY } from '@sync/civic/press/CivicVotes.copy';
import { describe, expect, it } from 'vitest';
import type { Element } from '../layout';
import { ballot, ledger } from './civic';
import { metaOf } from './meta';
import { theme } from './theme';

const t = theme('he', 0.7);
const copy = CIVIC_VOTES_COPY.he;
const NOW = Date.parse('2026-09-28T12:00:00Z');

const open: CivicBallot = {
  vote: {
    id: 'v1',
    title: 'בטיחות מדרכות',
    municipality: 'רעננה',
    category: 'safety',
    heat: 3,
    participants: 0,
    endDate: '2026-09-30T07:00:00Z',
  },
  openedAt: '2026-09-16T07:00:00Z',
  summary: 'תושבים דיווחו על פציעות.',
  options: [
    { id: 'o1', label: 'בעד' },
    { id: 'o2', label: 'נגד' },
    { id: 'o3', label: 'נמנע' },
  ],
  source: { comments: 6, reactions: 59, posts: 1, url: null, observedAt: '2026-09-27T12:00:00Z' },
};

const flatten = (element: Element): Element[] =>
  element.kind === 'box' ? [element, ...element.children.flatMap(flatten)] : [element];

const choicesIn = (element: Element) =>
  flatten(element).filter((e) => metaOf(e)?.role === 'choice');

describe('a ballot on the canvas', () => {
  it('sets the answers as equal cells in the order given, marks by index, each leaving for the topic', () => {
    const answers = choicesIn(
      ballot(t, open, { id: 'd', locale: 'he', copy, now: NOW, first: true })
    ).filter((e) => e.id?.startsWith('d:answer:'));
    expect(answers.map((e) => e.id)).toEqual(['d:answer:o1', 'd:answer:o2', 'd:answer:o3']);
    expect(new Set(answers.map((e) => e.style.basis))).toEqual(new Set([`${100 / 3}%`]));
    const marks = answers.map((e) =>
      flatten(e)
        .map(metaOf)
        .find((m) => m?.role === 'mark')
    );
    expect(marks.map((m) => (m?.role === 'mark' ? m.symbol : null))).toEqual([
      'circle',
      'triangle',
      'diamond',
    ]);
    const first = metaOf(answers[0]!);
    expect(first?.role === 'choice' && first.target).toEqual({
      kind: 'leaves',
      path: 'votes/v1?option=o1',
    });
  });

  it('is neutral: the answers permuted, every box keeps its size', () => {
    const shuffled: CivicBallot = { ...open, options: [...open.options].reverse() };
    const sizes = (b: CivicBallot) =>
      choicesIn(ballot(t, b, { id: 'd', locale: 'he', copy, now: NOW, first: false })).map((e) => [
        e.style.basis,
        e.style.grow,
        e.style.shrink,
      ]);
    expect(sizes(shuffled)).toEqual(sizes(open));
  });
});

describe('the ledger', () => {
  it('prints closures in the order given with a bar per result, and says when nobody answered', () => {
    const record: ClosedRecord = {
      closed: 2,
      unanswered: 1,
      recent: [
        {
          id: 'c1',
          title: 'חניה',
          scope: 'רעננה',
          category: null,
          openedAt: null,
          closedAt: '2026-09-20T00:00:00Z',
          participants: 4,
          results: [
            { id: 'a', label: 'בעד', votes: 1 },
            { id: 'b', label: 'נגד', votes: 3 },
          ],
        },
        {
          id: 'c2',
          title: 'גינה',
          scope: 'רעננה',
          category: null,
          openedAt: null,
          closedAt: '2026-09-10T00:00:00Z',
          participants: 0,
          results: [{ id: 'a', label: 'בעד', votes: 0 }],
        },
      ],
    };
    const bars = flatten(ledger(t, record, { id: 'r', locale: 'he', copy })).filter(
      (e) => metaOf(e)?.role === 'bar'
    );
    expect(bars.map((e) => e.style.width)).toEqual(['25%', '75%']);
    const texts = flatten(ledger(t, record, { id: 'r', locale: 'he', copy }))
      .filter((e) => e.kind === 'text')
      .map((e) => e.runs.map((r) => r.text).join(''));
    expect(texts).toContain(copy.closedEmpty);
  });
});
