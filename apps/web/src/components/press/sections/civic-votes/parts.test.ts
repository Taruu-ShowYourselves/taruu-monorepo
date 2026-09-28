import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { CivicBallot } from '@/lib/living-consensus/ballot';
import { CIVIC_VOTES_COPY } from './copy';
import { AnswerGroup } from './parts';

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
