/**
 * Living Consensus - why each region looks the way it does.
 *
 * The debug inspector prints these; they are also the audit trail the spec
 * asks for (§22). Every sentence is derived from the same inputs the layout
 * used, so an explanation can never disagree with the picture.
 */

import { LAYOUT, SCENE } from './params';
import type { CivicSceneState, SceneLayout, VisualExplanation } from './domain';

export function explainLayout(scene: CivicSceneState, layout: SceneLayout): VisualExplanation[] {
  const byKey = new Map(scene.clusters.map((cluster, rank) => [cluster.key, { cluster, rank }]));
  const hidden = scene.overflow.reduce((n, cluster) => n + cluster.openCount, 0);

  return layout.clusters.map((region) => {
    const entry = region.key === 'overflow' ? null : byKey.get(region.key);
    const open = entry ? entry.cluster.openCount : hidden;
    const size = entry ? entry.cluster.size : undefined;
    return {
      key: region.key,
      sizeReason:
        `open topics = ${open}; size = min(1, log1p(${open})/log1p(${SCENE.sizeReference}))` +
        (size === undefined ? '' : ` = ${size.toFixed(3)}`) +
        `; radius = ${region.radius.toFixed(1)}px`,
      orderReason: entry
        ? `rank ${entry.rank + 1} by open topics, ties by key; topics inside ordered by heat, closing date, id`
        : `overflow: ${scene.overflow.length} groups, ${hidden} topics beyond the field`,
      positionReason: layout.fallback
        ? 'stable grid fallback'
        : `anchor ${((region.anchor * 180) / Math.PI).toFixed(1)}° from hash(scope:group); ` +
          `separated over label bounds, ≤${LAYOUT.maxShift}px shift from previous frame`,
    };
  });
}

/** The inputs a visual quantity may read. Asserted by the neutrality test. */
export const PROMINENCE_INPUTS = ['category', 'heat', 'endDate', 'id', 'municipality'] as const;
