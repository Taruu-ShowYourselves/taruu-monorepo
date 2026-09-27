import { describe, expect, it } from 'vitest';
import { buildScene, buildScopes } from './build-scene';
import { SCENE } from './params';
import type { SceneVote } from './domain';
import type { CivicCategory } from '@sync/shared';

let counter = 0;
function vote(overrides: Partial<SceneVote> = {}): SceneVote {
  counter += 1;
  return {
    id: `v${String(counter).padStart(4, '0')}`,
    title: `topic ${counter}`,
    municipality: 'בת ים',
    category: 'safety',
    heat: 10,
    participants: 0,
    endDate: '2026-10-10T00:00:00.000Z',
    ...overrides,
  };
}

describe('buildScopes', () => {
  it('orders municipalities by open topics, ties by name', () => {
    const scopes = buildScopes([
      vote({ municipality: 'רחובות' }),
      vote({ municipality: 'בת ים' }),
      vote({ municipality: 'בת ים' }),
      vote({ municipality: 'אשדוד' }),
    ]);
    expect(scopes.map((s) => [s.id, s.openCount])).toEqual([
      ['בת ים', 2],
      ['אשדוד', 1],
      ['רחובות', 1],
    ]);
  });
});

describe('buildScene', () => {
  it('keeps only the scope and groups by category', () => {
    const scene = buildScene('בת ים', [
      vote({ category: 'safety' }),
      vote({ category: 'safety' }),
      vote({ category: 'traffic' }),
      vote({ municipality: 'רחובות', category: 'housing' }),
    ]);
    expect(scene.scope).toEqual({
      kind: 'municipality',
      id: 'בת ים',
      openCount: 3,
    });
    expect(scene.clusters.map((c) => [c.key, c.openCount])).toEqual([
      ['safety', 2],
      ['traffic', 1],
    ]);
  });

  it('keeps unclassified topics apart from the real "other" category', () => {
    const scene = buildScene('בת ים', [vote({ category: null }), vote({ category: 'other' })]);
    expect(scene.clusters.map((c) => c.key).sort()).toEqual(['other', 'uncategorised']);
  });

  it('orders topics inside a group by heat, then closing date, then id', () => {
    const cold = vote({ heat: 5 });
    const hotLate = vote({ heat: 80, endDate: '2026-12-01T00:00:00.000Z' });
    const hotSoon = vote({ heat: 80, endDate: '2026-10-01T00:00:00.000Z' });
    const scene = buildScene('בת ים', [cold, hotLate, hotSoon]);
    expect(scene.clusters[0].votes.map((v) => v.id)).toEqual([hotSoon.id, hotLate.id, cold.id]);
  });

  it('is independent of input order', () => {
    const votes = Array.from({ length: 30 }, (_, i) =>
      vote({
        category: (['safety', 'traffic', 'budget'] as const)[i % 3],
        heat: i * 3,
      })
    );
    expect(buildScene('בת ים', [...votes].reverse())).toEqual(buildScene('בת ים', votes));
  });

  it('sends groups beyond the field to overflow, keeping every topic', () => {
    const categories: CivicCategory[] = [
      'safety',
      'infrastructure',
      'governance',
      'sanitation',
      'traffic',
      'education',
      'green_space',
      'budget',
      'housing',
      'culture',
    ];
    const votes = categories.flatMap((category, i) =>
      Array.from({ length: categories.length - i }, () => vote({ category }))
    );
    const scene = buildScene('בת ים', votes);

    expect(scene.clusters).toHaveLength(SCENE.maxRegions - 1);
    expect(scene.overflow.map((c) => c.key)).toEqual(['budget', 'housing', 'culture']);
    const shown = [...scene.clusters, ...scene.overflow].reduce((n, c) => n + c.votes.length, 0);
    expect(shown).toBe(votes.length);
  });

  it('sizes a group from its own count only', () => {
    const base = [vote({ category: 'safety' }), vote({ category: 'traffic' })];
    const grown = [...base, ...Array.from({ length: 40 }, () => vote({ category: 'safety' }))];
    const traffic = (votes: SceneVote[]) =>
      buildScene('בת ים', votes).clusters.find((c) => c.key === 'traffic')?.size;
    expect(traffic(grown)).toBe(traffic(base));
  });

  it('changes topology on membership, not on heat or participation', () => {
    const votes = [vote(), vote({ category: 'traffic' })];
    const scene = buildScene('בת ים', votes);
    const warmer = votes.map((v) => ({
      ...v,
      heat: v.heat + 40,
      participants: 9,
    }));
    expect(buildScene('בת ים', warmer).topology).toBe(scene.topology);
    expect(buildScene('בת ים', [...votes, vote()]).topology).not.toBe(scene.topology);
    const moved = [{ ...votes[0], category: 'budget' as const }, votes[1]];
    expect(buildScene('בת ים', moved).topology).not.toBe(scene.topology);
  });

  it('builds an empty scene for a scope with nothing open', () => {
    const scene = buildScene('חיפה', [vote()]);
    expect(scene.clusters).toEqual([]);
    expect(scene.overflow).toEqual([]);
    expect(scene.scope.openCount).toBe(0);
  });
});

describe('buildScene on a compact field', () => {
  it('shows fewer regions and still keeps every topic reachable', () => {
    const categories: CivicCategory[] = [
      'safety',
      'infrastructure',
      'governance',
      'sanitation',
      'traffic',
      'education',
      'green_space',
      'budget',
    ];
    const votes = categories.flatMap((category, i) =>
      Array.from({ length: categories.length - i }, () => vote({ category }))
    );
    const scene = buildScene('בת ים', votes, { maxRegions: 6 });
    expect(scene.clusters).toHaveLength(5);
    expect(scene.overflow).toHaveLength(3);
    const shown = [...scene.clusters, ...scene.overflow].reduce((n, c) => n + c.votes.length, 0);
    expect(shown).toBe(votes.length);
  });
});
