/**
 * Living Consensus - the only quantities that shape the field.
 *
 * Ordering reuses the desk's heat ranking unchanged; sizing is an absolute,
 * bounded function of how many topics a group holds. Nothing here reads a
 * ballot: `SceneVote` does not carry one.
 */

import type { CivicCluster, ClusterKey, SceneVote } from './domain';

/** log1p(n) / log1p(reference), capped at 1. Non-finite or non-positive → 0. */
export function logScale(n: number, reference: number): number {
  if (!Number.isFinite(n) || n <= 0 || reference <= 0) return 0;
  return Math.min(1, Math.log1p(n) / Math.log1p(reference));
}

/** Desk order: hottest first, then soonest to close, then id. Total and stable. */
export function compareVotes(a: SceneVote, b: SceneVote): number {
  return (
    b.heat - a.heat ||
    Date.parse(a.endDate) - Date.parse(b.endDate) ||
    (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
  );
}

/** Groups: most open topics first, ties by key so the order is total. */
export function compareClusters(
  a: Pick<CivicCluster, 'openCount' | 'key'>,
  b: Pick<CivicCluster, 'openCount' | 'key'>
): number {
  return b.openCount - a.openCount || compareKeys(a.key, b.key);
}

function compareKeys(a: ClusterKey, b: ClusterKey): number {
  return a < b ? -1 : a > b ? 1 : 0;
}
