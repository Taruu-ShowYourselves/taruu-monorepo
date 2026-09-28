import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { CivicBallot } from '@/lib/living-consensus/ballot';
import { CIVIC_VOTES_COPY } from './copy';
import { AnswerGroup, longestWord } from './parts';

const ballot: CivicBallot = {
  vote: {
    id: 'v1',
    title: 'Topic',
    municipality: 'חיפה',
    category: null,
    heat: 0,
    participants: 0,
    endDate: '2026-12-31T00:00:00.000Z',
  },
  openedAt: null,
  summary: null,
  options: [
    { id: 'o1', label: 'בעד' },
    { id: 'o2', label: 'נגד' },
  ],
  source: null,
};

const group = (props: { describedBy?: string; answered?: string | null }) =>
  renderToStaticMarkup(
    createElement(AnswerGroup, {
      ballot,
      t: CIVIC_VOTES_COPY.he,
      titleId: 'title',
      onAnswer: () => {},
      pendingId: null,
      ...props,
    })
  );

describe('AnswerGroup', () => {
  it('is described by the line it is given, while answering', () => {
    expect(group({ describedBy: 'how' })).toContain('aria-describedby="how"');
  });

  it('keeps that description once answered', () => {
    const html = group({ describedBy: 'how', answered: 'o1' });
    expect(html).toContain('role="group"');
    expect(html).toContain('aria-describedby="how"');
  });

  it('carries no description when none is given', () => {
    expect(group({})).not.toContain('aria-describedby');
    expect(group({ answered: 'o1' })).not.toContain('aria-describedby');
  });
});

describe('longestWord', () => {
  it('is the longest single word, since a label may wrap between its words', () => {
    expect(longestWord(['בעד', 'נגד', 'נמנע'])).toBe(4);
    expect(longestWord(['בעד בתנאים מסוימים', 'נגד'])).toBe(7);
  });

  it('counts characters, not UTF-16 units', () => {
    expect(longestWord(['👍🏽 כן'])).toBe(2);
  });

  it('is 0 for a ballot with no labels', () => {
    expect(longestWord([])).toBe(0);
  });
});

describe('AnswerGroup semantics', () => {
  it('says each answer opens a dialog, and sizes its cells from the data', () => {
    const html = group({});
    expect(html.match(/aria-haspopup="dialog"/g)).toHaveLength(2);
    expect(html).toContain('--answer-glyphs:3');
  });
});
