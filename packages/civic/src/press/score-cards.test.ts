import { describe, expect, it } from 'vitest';
import { STAGE_COPY } from './BeatStages.copy';
import { CARD_MARKS, CARD_SLOTS, DEMO_AUTHORITIES, DEMO_GOV } from './field';
import { bandGlyph, NO_SCORES, scoreCards, SHOWN_AUTHORITIES } from './score-cards';

const SCOPE = 'כנסת ישראל';
const copy = STAGE_COPY.he;

describe('the score cards', () => {
  it('prints the demonstration, stamped, where nothing is read yet', () => {
    const cards = scoreCards(NO_SCORES, copy, SCOPE);
    expect(cards).toHaveLength(3 + DEMO_AUTHORITIES.length);
    expect(cards.every((card) => card.demo)).toBe(true);
    expect(cards.slice(0, 3).map((card) => card.score)).toEqual([
      DEMO_GOV.overall,
      DEMO_GOV.representation,
      DEMO_GOV.engagement,
    ]);
    expect(cards.slice(3).map((card) => card.label)).toEqual(
      DEMO_AUTHORITIES.map((authority) => authority.municipality)
    );
    // The national axes read the scope where no term number does.
    expect(cards[0]?.sub).toBe(SCOPE);
    // The authorities' line: their open topics, then the kicker's own word.
    expect(cards[3]?.sub).toBe(`${DEMO_AUTHORITIES[0].openTopics} · רשויות`);
  });

  it('lets a measured score win over its demo, and stamps only the unmeasured', () => {
    const cards = scoreCards(
      {
        gov: { knessetNum: 25, overallScore: null, representationScore: 7, engagementScore: null },
        authorities: [],
      },
      copy,
      SCOPE
    );
    expect(cards[0]).toMatchObject({ score: DEMO_GOV.overall, demo: true, sub: 'כנסת 25' });
    expect(cards[1]).toMatchObject({ score: 7, demo: false });
    expect(cards[2]).toMatchObject({ score: DEMO_GOV.engagement, demo: true });
  });

  it('hangs the busiest authorities, their own score or the demo in slot order', () => {
    const cards = scoreCards(
      {
        gov: null,
        authorities: [
          { municipality: 'א', openTopics: 2, overallScore: 40 },
          { municipality: 'ב', openTopics: 9, overallScore: null },
          { municipality: 'ג', openTopics: 5, overallScore: -3 },
          { municipality: 'ד', openTopics: 7, overallScore: 1 },
        ],
      },
      copy,
      SCOPE
    );
    const towns = cards.slice(3);
    expect(towns).toHaveLength(SHOWN_AUTHORITIES);
    expect(towns.map((card) => card.label)).toEqual(['ב', 'ד', 'ג']);
    expect(towns[0]).toMatchObject({ score: DEMO_AUTHORITIES[0].score, demo: true });
    expect(towns[1]).toMatchObject({ score: 1, demo: false });
    expect(new Set(cards.map((card) => card.key)).size).toBe(cards.length);
  });

  it('has a slot and an instrument for every card', () => {
    const cards = scoreCards(NO_SCORES, copy, SCOPE);
    expect(CARD_SLOTS.length).toBeGreaterThanOrEqual(cards.length);
    expect(new Set(CARD_MARKS.slice(0, cards.length)).size).toBe(cards.length);
  });

  it('draws the band as its arrow', () => {
    expect([bandGlyph('up'), bandGlyph('down'), bandGlyph('flat'), bandGlyph('none')]).toEqual([
      '▲',
      '▼',
      '•',
      '•',
    ]);
  });
});
