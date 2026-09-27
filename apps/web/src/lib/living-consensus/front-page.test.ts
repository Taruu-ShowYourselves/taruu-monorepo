import { describe, expect, it } from 'vitest';
import {
  FRONT_VARIANTS,
  collageStep,
  composeFrontPage,
  horizonOf,
  isFrontVariant,
} from './front-page';
import { FRONT } from './params';
import { rankByPressure } from './pressure';
import type { SceneVote } from './domain';

const NOW = Date.parse('2026-09-27T12:00:00Z');
const votes: SceneVote[] = Array.from({ length: 40 }, (_, i) => ({
  id: `v${String(i).padStart(2, '0')}`,
  title: `topic ${i}`,
  municipality: 'm',
  category: null,
  heat: (i * 37) % 100,
  participants: i,
  endDate: new Date(NOW + ((i * 13) % 400) * 3_600_000).toISOString(),
}));
const ranked = rankByPressure(votes, NOW);

describe('composeFrontPage', () => {
  it.each(FRONT_VARIANTS)('%s prints every open topic exactly once', (variant) => {
    const page = composeFrontPage(variant, ranked, NOW);
    const ids = page.blocks.flatMap((block) => block.stories.map((s) => s.vote.id));
    expect(ids).toHaveLength(votes.length);
    expect(new Set(ids)).toEqual(new Set(votes.map((v) => v.id)));
  });

  it.each(FRONT_VARIANTS)('%s keeps pressure order inside every block', (variant) => {
    for (const block of composeFrontPage(variant, ranked, NOW).blocks) {
      const ranks = block.stories.map((s) => s.rank);
      expect(ranks).toEqual([...ranks].sort((a, b) => a - b));
    }
  });

  it('broadsheet leads with the most pressing story', () => {
    const page = composeFrontPage('broadsheet', ranked, NOW);
    expect(page.blocks[0].stories[0].rank).toBe(0);
    expect(page.blocks[0].stories[0].weight).toBe('lead');
    expect(page.blocks[1].stories).toHaveLength(FRONT.broadsheet.features);
  });

  it('columns file each story under its closing horizon', () => {
    for (const block of composeFrontPage('columns', ranked, NOW).blocks) {
      for (const s of block.stories) expect(horizonOf(s.vote.endDate, NOW)).toBe(block.key);
    }
  });

  it('handles an empty scope', () => {
    for (const variant of FRONT_VARIANTS) {
      const page = composeFrontPage(variant, [], NOW);
      expect(page.blocks.every((b) => b.stories.length === 0)).toBe(true);
    }
  });
});

describe('collageStep', () => {
  it('holds 1, 2, 4, 8 stories per step, capped at the smallest step', () => {
    expect([0, 1, 2, 3, 6, 7, 14, 15].map(collageStep)).toEqual([0, 1, 1, 2, 2, 3, 3, 4]);
    expect(collageStep(1000)).toBe(FRONT.collageSteps - 1);
  });
});

describe('isFrontVariant', () => {
  it('accepts only the three compositions', () => {
    expect(isFrontVariant('collage')).toBe(true);
    expect(isFrontVariant('bento')).toBe(false);
  });
});
