/**
 * The scopes a set of open votes is addressed to: one per municipality, the
 * busiest first, ties by the Hebrew collation. The desks' town band and the
 * field's town readings share this order.
 */

import type { CivicScope, SceneVote } from './domain';

export function buildScopes(votes: readonly Pick<SceneVote, 'municipality'>[]): CivicScope[] {
  const counts = new Map<string, number>();
  for (const vote of votes) {
    counts.set(vote.municipality, (counts.get(vote.municipality) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([id, openCount]) => ({
      kind: 'municipality' as const,
      id,
      openCount,
    }))
    .sort((a, b) => b.openCount - a.openCount || a.id.localeCompare(b.id, 'he'));
}
