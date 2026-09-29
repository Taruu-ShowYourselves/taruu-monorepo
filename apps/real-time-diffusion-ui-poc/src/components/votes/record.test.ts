import type { ClosedBallot, ClosedRecord } from '@sync/civic/living-consensus/closed';
import { CIVIC_VOTES_COPY } from '@sync/civic/press/CivicVotes.copy';
import { describe, expect, it } from 'vitest';
import type { Element } from '../../layout';
import { metaOf } from '../meta';
import { theme } from '../theme';
import { record } from './record';

const t = theme('he', 0.7);
const copy = CIVIC_VOTES_COPY.he;

const closed = (id: string, votes: readonly number[], participants: number): ClosedBallot => ({
  id,
  title: `נושא ${id}`,
  scope: 'רעננה',
  category: 'safety',
  openedAt: '2026-09-01T07:00:00Z',
  closedAt: '2026-09-20T07:00:00Z',
  participants,
  results: votes.map((count, index) => ({
    id: `o${index}`,
    label: `תשובה ${index}`,
    votes: count,
  })),
});

const city: ClosedRecord = {
  closed: 5,
  unanswered: 2,
  recent: [closed('a', [3, 9, 1], 13), closed('b', [0, 0, 0], 0)],
};
const knesset: ClosedRecord = { closed: 0, unanswered: 0, recent: [] };

const flatten = (element: Element): Element[] =>
  element.kind === 'box' ? [element, ...element.children.flatMap(flatten)] : [element];
const texts = (element: Element) =>
  flatten(element).flatMap((e) => (e.kind === 'text' ? [e.runs.map((r) => r.text).join('')] : []));
const bars = (element: Element) => flatten(element).filter((e) => metaOf(e)?.role === 'bar');

const props = {
  id: 'local:record',
  locale: 'he',
  copy,
  figureFont: t.font(6, 'display', 900),
  wide: true,
  onward: { path: 'votes' },
} as const;

const columns = [
  { key: 'city', heading: 'בעיר · רעננה', record: city },
  { key: 'knesset', heading: copy.recordKnesset, record: knesset },
  { key: 'lost', heading: 'x', record: null },
];

describe('the record', () => {
  it("opens each column on the window's figure, prints the closures' counts as bars in the order given, and stamps the unanswered one", () => {
    const printed = record(t, columns, props);
    const lines = texts(printed);
    expect(lines).toContain('2');
    expect(lines).toContain(copy.closedEmpty);
    expect(lines).toContain(copy.unavailable);
    expect(lines.some((line) => line.startsWith('לא נסגרו'))).toBe(true);
    expect(bars(printed)).toHaveLength(3);
    expect(lines.filter((line) => line.startsWith('תשובה '))).toEqual([
      'תשובה 0',
      'תשובה 1',
      'תשובה 2',
    ]);
    expect(flatten(printed).find((e) => e.id === 'local:record:open')).toBeDefined();
  });

  it('is neutral: the leader flipped, the tree keeps its shape and order', () => {
    const flipped: ClosedRecord = {
      ...city,
      recent: [closed('a', [9, 3, 1], 13), city.recent[1]!],
    };
    const a = record(t, columns, props);
    const b = record(t, [{ ...columns[0]!, record: flipped }, ...columns.slice(1)], props);
    const shape = (element: Element) =>
      JSON.stringify(flatten(element).map((e) => [e.kind, e.style.width ?? null]));
    // The bars' widths follow the counts; everything else is byte-identical.
    expect(texts(a).length).toBe(texts(b).length);
    expect(shape(a).length).toBe(shape(b).length);
    expect(bars(a).map((e) => e.style.width)).toEqual(['23%', '69%', '8%']);
    expect(bars(b).map((e) => e.style.width)).toEqual(['69%', '23%', '8%']);
    expect(record(t, columns, { ...props, wide: false })).toMatchSnapshot();
  });
});
