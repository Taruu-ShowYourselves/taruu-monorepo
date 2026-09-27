/**
 * Neutrality, end to end.
 *
 * What breaks if this fails: the civic field starts making a topic look more
 * important because of which way its residents are voting, or because of how
 * their reactions split between kinds. Prominence may depend on structural
 * facts only (docs/LIVING_CONSENSUS_ARCHITECTURE.md §4). This test drives the
 * whole pipeline - ledger row → SceneVote → scene → layout - and varies
 * everything a ballot or a reaction split could carry while holding the
 * structural totals fixed. Membership, order, sizes and positions must not
 * move by a pixel.
 */

import { describe, expect, it } from 'vitest';
import { CIVIC_CATEGORIES, CIVIC_CATEGORY_LABELS } from '@sync/shared';
import type { CivicSceneRow } from '@/lib/supabase/db';
import { toSceneVote } from '@/server/read/civic-scene-adapter';
import { buildScene } from './build-scene';
import { layoutScene, type RegionKey } from './layout';
import { seededRandom } from './seed';

const labelOf = (key: RegionKey) =>
  key === 'overflow'
    ? 'נושאים נוספים'
    : key === 'uncategorised'
      ? 'ללא סיווג'
      : CIVIC_CATEGORY_LABELS[key].he;

const KINDS = ['like', 'love', 'haha', 'wow', 'sad', 'angry'] as const;

interface Ledger {
  row: CivicSceneRow;
  reactionTotal: number;
}

function ledger(seed: number, count: number): Ledger[] {
  const random = seededRandom(seed);
  return Array.from({ length: count }, (_, i) => {
    const reactionTotal = Math.floor(random() * 900);
    return {
      reactionTotal,
      row: {
        id: `r${seed}-${String(i).padStart(4, '0')}`,
        title: `topic ${i}`,
        municipality_id: 'בת ים',
        category: CIVIC_CATEGORIES[Math.floor(random() * CIVIC_CATEGORIES.length)],
        participant_count: Math.floor(random() * 80),
        end_date: new Date(Date.UTC(2026, 9, 1 + (i % 28))).toISOString(),
        vote_sources: {
          comments_count: Math.floor(random() * 200),
          reactions: { like: reactionTotal },
        },
      },
    };
  });
}

/** Same totals, different split across reaction kinds. */
function resplit(total: number, random: () => number): Record<string, number> {
  const weights = KINDS.map(() => random());
  const sum = weights.reduce((a, b) => a + b, 0) || 1;
  const parts = weights.map((w) => Math.floor((w / sum) * total));
  parts[0] += total - parts.reduce((a, b) => a + b, 0);
  return Object.fromEntries(KINDS.map((kind, i) => [kind, parts[i]]));
}

/** Ballot data a row might be joined with: tallies redistributed, labels swapped. */
function withBallot(row: CivicSceneRow, random: () => number): CivicSceneRow {
  const total = 1000;
  const forVotes = Math.floor(random() * total);
  return Object.assign({}, row, {
    vote_options: [
      { text: random() < 0.5 ? 'בעד' : 'נגד', votes: forVotes },
      { text: random() < 0.5 ? 'נגד' : 'בעד', votes: total - forVotes },
    ],
  });
}

function pipeline(rows: CivicSceneRow[]) {
  const votes = rows.map(toSceneVote);
  const scene = buildScene('בת ים', votes);
  const layouts = [
    { width: 390, height: 700 },
    { width: 1280, height: 720 },
  ].map((viewport) => layoutScene(scene, viewport, { direction: 'rtl', labelOf }));
  return { scene, layouts };
}

describe('civic field neutrality', () => {
  it('ignores ballot direction, option labels and reaction-kind split', () => {
    for (let seed = 1; seed <= 12; seed += 1) {
      const base = ledger(seed, 120);
      const reference = pipeline(base.map((entry) => entry.row));

      const random = seededRandom(seed * 7919);
      const perturbed = base.map(({ row, reactionTotal }) => {
        const source = Array.isArray(row.vote_sources) ? row.vote_sources[0] : row.vote_sources;
        return withBallot(
          {
            ...row,
            vote_sources: {
              comments_count: source?.comments_count ?? 0,
              reactions: resplit(reactionTotal, random),
            },
          },
          random
        );
      });

      expect(pipeline(perturbed)).toEqual(reference);
    }
  });

  it('builds scene votes that carry no ballot field at all', () => {
    const [entry] = ledger(99, 1);
    const vote = toSceneVote(withBallot(entry.row, seededRandom(1)));
    expect(Object.keys(vote).sort()).toEqual(
      ['category', 'endDate', 'heat', 'id', 'municipality', 'participants', 'title'].sort()
    );
  });

  it('does not let participation re-rank or resize the field', () => {
    const base = ledger(5, 80).map((entry) => entry.row);
    const reference = pipeline(base);
    const busier = base.map((row, i) => ({
      ...row,
      participant_count: (i * 37) % 500,
    }));
    const result = pipeline(busier);
    expect(result.layouts).toEqual(reference.layouts);
    expect(result.scene.clusters.map((c) => c.votes.map((v) => v.id))).toEqual(
      reference.scene.clusters.map((c) => c.votes.map((v) => v.id))
    );
  });
});
