import type { CivicBallot } from '@sync/civic/living-consensus/ballot';
import type { ClosedRecord } from '@sync/civic/living-consensus/closed';
import { formatTimeLeft } from '@sync/civic/living-consensus/civic-format';
import { CIVIC_VOTES_COPY } from '@sync/civic/press/CivicVotes.copy';
import { describe, expect, it } from 'vitest';
import type { Element } from '../layout';
import { ballot, ledger, queue } from './civic';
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

const card = {
  id: 'd',
  locale: 'he',
  copy,
  now: NOW,
  desk: 'local',
  position: 1,
  total: 3,
  previous: null,
  next: null,
  questionFont: t.font(3, 'display', 800),
} as const;

/** The heavy frames the answers sit in, in order. */
const cellsIn = (element: Element) =>
  flatten(element).filter((e) => {
    const m = metaOf(e);
    return (
      m?.role === 'frame' &&
      e.kind === 'box' &&
      choicesIn(e).some((c) => c.id?.startsWith('d:answer:'))
    );
  });

describe('a ballot on the canvas', () => {
  it('sets the answers as equal framed cells in the order given, marks by index, each leaving for the topic', () => {
    const answers = choicesIn(ballot(t, open, card)).filter((e) => e.id?.startsWith('d:answer:'));
    expect(answers.map((e) => e.id)).toEqual(['d:answer:o1', 'd:answer:o2', 'd:answer:o3']);
    const cells = cellsIn(ballot(t, open, card));
    expect(cells).toHaveLength(3);
    // Three answers share one row; a fifth starts a second.
    const rowsOf = (b: CivicBallot) =>
      flatten(ballot(t, b, card)).filter(
        (e) =>
          e.kind === 'box' &&
          e.children.length > 0 &&
          e.children.every((c) => cellsIn(c).length === 1 && metaOf(c)?.role === 'frame')
      );
    expect(rowsOf(open).map((r) => (r.kind === 'box' ? r.children.length : 0))).toEqual([3]);
    const five: CivicBallot = {
      ...open,
      options: [...open.options, { id: 'o4', label: 'ד' }, { id: 'o5', label: 'ה' }],
    };
    expect(rowsOf(five).map((r) => (r.kind === 'box' ? r.children.length : 0))).toEqual([4, 1]);
    expect(new Set(cells.map((e) => e.style.basis))).toEqual(new Set([`${100 / 3}%`]));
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

  it('is neutral: the answers permuted, every cell keeps its size', () => {
    const shuffled: CivicBallot = { ...open, options: [...open.options].reverse() };
    const sizes = (b: CivicBallot) =>
      cellsIn(ballot(t, b, card)).map((e) => [e.style.basis, e.style.grow, e.style.shrink]);
    expect(sizes(shuffled)).toEqual(sizes(open));
  });

  it('prints its place in the queue with the closing time in the red, and brings its neighbours in place', () => {
    const next: CivicBallot = { ...open, vote: { ...open.vote, id: 'v2', title: 'חניה' } };
    const drawn = ballot(t, open, { ...card, next });
    const line = flatten(drawn).find(
      (e) => e.kind === 'text' && e.runs.some((r) => r.key === 'red')
    );
    expect(line?.kind === 'text' && line.runs.map((r) => [r.text, r.key])).toEqual([
      [copy.ofTotal('1', '3'), 'body'],
      [' · ', 'body'],
      [copy.closes(formatTimeLeft(open.vote.endDate, NOW, 'he')!), 'red'],
    ]);
    const nav = choicesIn(drawn).filter((e) => e.id === 'd:next' || e.id === 'd:previous');
    expect(nav.map((e) => [e.id, metaOf(e)])).toEqual([
      [
        'd:next',
        {
          role: 'choice',
          target: { kind: 'acts', act: 'question', desk: 'local', vote: 'v2' },
          // `.navButton`: its heavy rule under it; hovered, the label and the rule in the red.
          states: {
            rest: { edge: { weight: expect.any(Number) as number, ink: 'ink', side: 'below' } },
            hover: {
              ink: 'red',
              edge: { weight: expect.any(Number) as number, ink: 'red', side: 'below' },
            },
          },
        },
      ],
    ]);
  });
});

describe('the rail', () => {
  it("lists the day in order, the card's index in the red, each a choice that brings its question in", () => {
    const second: CivicBallot = { ...open, vote: { ...open.vote, id: 'v2', title: 'חניה' } };
    const rail = queue(t, [open, second], {
      id: 'r',
      locale: 'he',
      copy,
      now: NOW,
      desk: 'local',
      current: 'v2',
      total: 5,
    });
    const indices = flatten(rail).filter(
      (e) => e.kind === 'text' && e.runs.length === 1 && /^[0-9]$/.test(e.runs[0]!.text)
    );
    expect(indices.map((e) => (e.kind === 'text' ? e.runs[0]!.key : null))).toEqual([
      'body',
      'red',
    ]);
    const items = choicesIn(rail);
    expect(items.map((e) => [e.id, metaOf(e)?.role === 'choice' && metaOf(e)])).toEqual([
      [
        'r:v1',
        { role: 'choice', target: { kind: 'acts', act: 'question', desk: 'local', vote: 'v1' } },
      ],
      [
        'r:v2',
        { role: 'choice', target: { kind: 'acts', act: 'question', desk: 'local', vote: 'v2' } },
      ],
      [
        'r:more',
        {
          role: 'choice',
          target: { kind: 'leaves', path: 'votes' },
          states: { hover: { ink: 'ink' } },
        },
      ],
    ]);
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
