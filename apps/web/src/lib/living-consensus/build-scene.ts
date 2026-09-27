/**
 * Living Consensus - SceneVote[] → CivicSceneState.
 *
 * Pure and total: the same votes produce the same scene, whatever order they
 * arrive in. Topics addressed to other municipalities are ignored, so the
 * caller can hand every open topic in the country and pick a scope.
 */

import { SCENE } from './params';
import { compareClusters, compareVotes, logScale } from './metrics';
import { hash32 } from './seed';
import type { CivicCluster, CivicSceneState, CivicScope, ClusterKey, SceneVote } from './domain';

/** Every municipality with open topics, most open first, ties by name. */
export function buildScopes(votes: readonly SceneVote[]): CivicScope[] {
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

export interface SceneOptions {
  /** Regions the field can show, overflow included. Defaults to the full field. */
  readonly maxRegions?: number;
}

export function buildScene(
  scopeId: string,
  votes: readonly SceneVote[],
  options: SceneOptions = {}
): CivicSceneState {
  const maxRegions = Math.max(2, options.maxRegions ?? SCENE.maxRegions);
  const inScope = votes.filter((vote) => vote.municipality === scopeId);

  const groups = new Map<ClusterKey, SceneVote[]>();
  for (const vote of inScope) {
    const key: ClusterKey = vote.category ?? 'uncategorised';
    const group = groups.get(key);
    if (group) group.push(vote);
    else groups.set(key, [vote]);
  }

  const clusters: CivicCluster[] = [...groups.entries()]
    .map(([key, members]) => ({
      key,
      votes: [...members].sort(compareVotes),
      openCount: members.length,
      size: logScale(members.length, SCENE.sizeReference),
    }))
    .sort(compareClusters);

  // The overflow region takes one of the field's places, so when it is needed
  // the field shows one group fewer.
  const visibleCount = clusters.length > maxRegions ? maxRegions - 1 : clusters.length;

  return {
    scope: { kind: 'municipality', id: scopeId, openCount: inScope.length },
    clusters: clusters.slice(0, visibleCount),
    overflow: clusters.slice(visibleCount),
    topology: topologyOf(scopeId, inScope),
  };
}

/** Changes only when a topic joins, leaves, or changes group. */
function topologyOf(scopeId: string, votes: readonly SceneVote[]): string {
  const members = votes
    .map((vote) => `${vote.id}:${vote.category ?? '-'}`)
    .sort()
    .join('|');
  return hash32(`${scopeId}#${members}`).toString(16);
}
