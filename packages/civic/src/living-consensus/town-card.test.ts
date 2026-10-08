import { describe, expect, it } from 'vitest';
import { isTownCard, type TownCard } from './town-card';

const card: TownCard = {
  town: 'רעננה',
  at: '2026-10-08T04:40:00.000Z',
  heard: {
    id: 't1',
    title: 'קשיים בנגישות לחוף',
    summary: null,
    town: 'רעננה',
    category: null,
    urgency: null,
    comments: 1,
    reactions: 83,
    heardAt: '2026-10-07T04:03:00.000Z',
  },
  heardTotal: 281,
  closure: {
    id: 'v1',
    title: 'מיגוניות לא נגישות',
    closedAt: '2026-09-24T21:00:00.000Z',
    participants: 0,
    state: 'unanswered',
  },
  closedTotal: 346,
};

describe("a town's card", () => {
  it('reads a card with what the town holds, or with nothing of either', () => {
    expect(isTownCard(card)).toBe(true);
    expect(isTownCard({ ...card, heard: null, heardTotal: 0, closure: null, closedTotal: 0 })).toBe(true);
  });

  it('refuses a body it could not print: a missing count, an unknown state, a bad time', () => {
    expect(isTownCard({ ...card, heardTotal: -1 })).toBe(false);
    expect(isTownCard({ ...card, closure: { ...card.closure, state: 'won' } })).toBe(false);
    expect(isTownCard({ ...card, at: 'now' })).toBe(false);
    expect(isTownCard(null)).toBe(false);
  });
});
