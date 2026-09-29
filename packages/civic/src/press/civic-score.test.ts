import { describe, expect, it } from 'vitest';
import { bestCivicCity, civicScore } from './civic-score';

describe('the civic score', () => {
  it('weighs participants four, comments three, reactions and posts one', () => {
    expect(
      civicScore({
        municipality: 'חיפה',
        participantCount: 2,
        source: { reactionsTotal: 5, commentsCount: 1, postCount: 3 },
      })
    ).toBe(8 + 5 + 3 + 3);
    expect(civicScore({ municipality: 'חיפה', participantCount: 1, source: null })).toBe(4);
  });

  it('names the town whose topics sum highest, and none without a town', () => {
    expect(
      bestCivicCity([
        { municipality: 'חיפה', participantCount: 1 },
        { municipality: 'עכו', participantCount: 1 },
        { municipality: 'עכו', participantCount: 1 },
        { municipality: null, participantCount: 100 },
      ])
    ).toBe('עכו');
    expect(bestCivicCity([{ municipality: '', participantCount: 9 }])).toBeNull();
  });
});
