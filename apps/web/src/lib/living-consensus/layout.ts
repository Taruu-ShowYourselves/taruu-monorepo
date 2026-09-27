/**
 * Living Consensus - CivicSceneState + viewport → SceneLayout.
 *
 * Deterministic: identical scene, viewport, direction and labels always give
 * the identical layout. A group's side of the field comes from a hash of
 * `scope:group`, so it keeps its place as other groups come and go; ties and
 * iteration order are fixed by index, never by object identity or time.
 *
 * Any failure - an impossible viewport, a non-finite coordinate - yields the
 * stable grid instead of a broken field.
 */

import { LAYOUT, SCENE } from './params';
import { logScale } from './metrics';
import { unitHash } from './seed';
import type {
  Box,
  CivicSceneState,
  ClusterKey,
  Direction,
  PositionedCluster,
  SceneLayout,
  Viewport,
} from './domain';

export type RegionKey = ClusterKey | 'overflow';

export interface LayoutOptions {
  readonly direction: Direction;
  /** The label each region prints - its length sets the collision bounds. */
  readonly labelOf: (key: RegionKey) => string;
  /** The layout on screen now; surviving regions move at most `maxShift`. */
  readonly previous?: SceneLayout;
  /**
   * The scope hub printed at the field's centre (name over open count). It is
   * an immovable obstacle: regions are kept off it.
   */
  readonly hub?: { readonly name: string; readonly count: string };
}

interface Region {
  readonly key: RegionKey;
  readonly size: number;
  readonly anchor: number;
  readonly radius: number;
  readonly halfWidth: number;
  /** Space below the region's centre: radius + gap + label. */
  readonly below: number;
}

const TAU = Math.PI * 2;

export function layoutScene(
  scene: CivicSceneState,
  viewport: Viewport,
  options: LayoutOptions
): SceneLayout {
  try {
    if (viewport.width < LAYOUT.minFieldWidth) return gridLayout(scene, viewport, options);
    const layout = fieldLayout(scene, viewport, options);
    assertFinite(layout);
    return layout;
  } catch {
    return gridLayout(scene, viewport, options);
  }
}

/** The keys a scene draws, in cluster order, overflow last. */
export function regionKeys(scene: CivicSceneState): RegionKey[] {
  const keys: RegionKey[] = scene.clusters.map((cluster) => cluster.key);
  if (scene.overflow.length > 0) keys.push('overflow');
  return keys;
}

function regionSizes(scene: CivicSceneState): Map<RegionKey, number> {
  const sizes = new Map<RegionKey, number>(
    scene.clusters.map((cluster) => [cluster.key, cluster.size])
  );
  if (scene.overflow.length > 0) {
    const hidden = scene.overflow.reduce((n, cluster) => n + cluster.openCount, 0);
    sizes.set('overflow', logScale(hidden, SCENE.sizeReference));
  }
  return sizes;
}

function labelBox(label: string): { width: number; height: number } {
  const font = LAYOUT.labelFontPx;
  const natural = label.length * font * LAYOUT.labelAdvance;
  const width = Math.min(natural, LAYOUT.labelMaxWidth);
  const lines = Math.max(1, Math.ceil(natural / LAYOUT.labelMaxWidth));
  // Title lines plus the count line beneath it.
  return { width, height: (lines + 1) * font * LAYOUT.labelLineHeight };
}

/** The hub's box, centred on the field. */
function hubBox(hub: NonNullable<LayoutOptions['hub']>, viewport: Viewport): Box {
  const nameWidth = hub.name.length * LAYOUT.hubFontPx * LAYOUT.labelAdvance;
  const countWidth = hub.count.length * LAYOUT.labelFontPx * LAYOUT.labelAdvance;
  const width = Math.max(nameWidth, countWidth) + LAYOUT.hubPadding * 2;
  const height =
    LAYOUT.hubFontPx + LAYOUT.labelFontPx * LAYOUT.labelLineHeight + LAYOUT.hubPadding * 2;
  const cx = viewport.width / 2;
  const cy = viewport.height / 2;
  return {
    left: cx - width / 2 - LAYOUT.labelGap,
    right: cx + width / 2 + LAYOUT.labelGap,
    top: cy - height / 2 - LAYOUT.labelGap,
    bottom: cy + height / 2 + LAYOUT.labelGap,
  };
}

function fieldLayout(
  scene: CivicSceneState,
  viewport: Viewport,
  options: LayoutOptions
): SceneLayout {
  const { width, height } = viewport;
  const pad = LAYOUT.padding;
  const shorter = Math.max(0, Math.min(width, height) - pad * 2);
  const sizes = regionSizes(scene);
  const keys = regionKeys(scene);

  // Anchors: order the regions by their seeded angle, then space them evenly
  // from a seeded offset. Each region keeps its relative side of the field;
  // even spacing keeps two hashes that land close together from colliding.
  const offset = unitHash(`${scene.scope.id}`) * TAU;
  const byHash = [...keys].sort(
    (a, b) =>
      unitHash(`${scene.scope.id}:${a}`) - unitHash(`${scene.scope.id}:${b}`) || (a < b ? -1 : 1)
  );
  const step = keys.length > 0 ? TAU / keys.length : 0;

  const regions: Region[] = keys.map((key) => {
    const size = sizes.get(key) ?? 0;
    const radius = shorter * (LAYOUT.radiusMin + (LAYOUT.radiusMax - LAYOUT.radiusMin) * size);
    const label = labelBox(options.labelOf(key));
    return {
      key,
      size,
      anchor: offset + byHash.indexOf(key) * step,
      radius,
      halfWidth: Math.max(radius, label.width / 2),
      below: radius + LAYOUT.labelGap + label.height,
    };
  });

  const cx = width / 2;
  const cy = height / 2;
  const rx = (width / 2 - pad) * LAYOUT.ringX;
  const ry = (height / 2 - pad) * LAYOUT.ringY;

  const points = regions.map((region) =>
    regions.length === 1
      ? { x: cx, y: cy }
      : {
          x: cx + Math.cos(region.anchor) * rx,
          y: cy + Math.sin(region.anchor) * ry,
        }
  );

  const clamp = (i: number) => {
    const region = regions[i];
    points[i] = {
      x: clampRange(points[i].x, pad + region.halfWidth, width - pad - region.halfWidth),
      y: clampRange(points[i].y, pad + region.radius, height - pad - region.below),
    };
  };

  const hub = options.hub ? hubBox(options.hub, viewport) : null;

  for (let iteration = 0; iteration < LAYOUT.separationIterations; iteration += 1) {
    let moved = false;
    if (hub) {
      // The hub does not move: an overlapping region takes the whole push,
      // along the cheaper axis, away from the centre.
      regions.forEach((region, i) => {
        const a = boundsOf(region, points[i]);
        const overlapX = Math.min(a.right, hub.right) - Math.max(a.left, hub.left);
        const overlapY = Math.min(a.bottom, hub.bottom) - Math.max(a.top, hub.top);
        if (overlapX <= 0 || overlapY <= 0) return;
        moved = true;
        if (overlapX < overlapY) {
          const sign = points[i].x < cx ? -1 : 1;
          points[i] = { x: points[i].x + sign * overlapX, y: points[i].y };
        } else {
          const sign = (a.top + a.bottom) / 2 < cy ? -1 : 1;
          points[i] = { x: points[i].x, y: points[i].y + sign * overlapY };
        }
        clamp(i);
      });
    }
    for (let i = 0; i < regions.length; i += 1) {
      for (let j = i + 1; j < regions.length; j += 1) {
        const a = boundsOf(regions[i], points[i]);
        const b = boundsOf(regions[j], points[j]);
        const overlapX = Math.min(a.right, b.right) - Math.max(a.left, b.left);
        const overlapY = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
        if (overlapX <= 0 || overlapY <= 0) continue;
        moved = true;
        // Minimal translation along the cheaper axis, split between the two.
        if (overlapX < overlapY) {
          const sign = points[i].x < points[j].x || (points[i].x === points[j].x && i < j) ? -1 : 1;
          points[i] = {
            x: points[i].x + (sign * overlapX) / 2,
            y: points[i].y,
          };
          points[j] = {
            x: points[j].x - (sign * overlapX) / 2,
            y: points[j].y,
          };
        } else {
          const sign = points[i].y < points[j].y || (points[i].y === points[j].y && i < j) ? -1 : 1;
          points[i] = {
            x: points[i].x,
            y: points[i].y + (sign * overlapY) / 2,
          };
          points[j] = {
            x: points[j].x,
            y: points[j].y - (sign * overlapY) / 2,
          };
        }
        clamp(i);
        clamp(j);
      }
    }
    if (!moved) break;
  }
  regions.forEach((_, i) => clamp(i));

  // Spatial memory across membership changes: a region that was already on
  // this field moves at most maxShift toward its new place.
  const previous = sameFrame(options.previous, viewport, options.direction)
    ? new Map(options.previous.clusters.map((cluster) => [cluster.key, cluster]))
    : null;

  const clusters: PositionedCluster[] = regions.map((region, i) => {
    let { x, y } = points[i];
    // Computed left-to-right; RTL mirrors the field.
    if (options.direction === 'rtl') x = width - x;
    const before = previous?.get(region.key);
    if (before) {
      const dx = x - before.x;
      const dy = y - before.y;
      const distance = Math.hypot(dx, dy);
      if (distance > LAYOUT.maxShift) {
        x = before.x + (dx / distance) * LAYOUT.maxShift;
        y = before.y + (dy / distance) * LAYOUT.maxShift;
      }
    }
    return {
      key: region.key,
      x,
      y,
      radius: region.radius,
      anchor: region.anchor,
      bounds: boundsOf(region, { x, y }),
    };
  });

  return { viewport, direction: options.direction, clusters, fallback: false };
}

/** Rows of equal cells, reading order for the direction. Never fails. */
export function gridLayout(
  scene: CivicSceneState,
  viewport: Viewport,
  options: LayoutOptions
): SceneLayout {
  const keys = regionKeys(scene);
  const sizes = regionSizes(scene);
  const pad = LAYOUT.padding;
  const innerWidth = Math.max(1, viewport.width - pad * 2);
  const innerHeight = Math.max(1, viewport.height - pad * 2);
  const columns = Math.max(
    1,
    Math.min(keys.length, Math.floor(innerWidth / (LAYOUT.labelMaxWidth + LAYOUT.labelGap)))
  );
  const rows = Math.max(1, Math.ceil(keys.length / columns));
  const cellWidth = innerWidth / columns;
  const cellHeight = innerHeight / rows;

  const clusters: PositionedCluster[] = keys.map((key, i) => {
    const column = i % columns;
    const row = Math.floor(i / columns);
    const leftToRight = pad + cellWidth * (column + 0.5);
    const x = options.direction === 'rtl' ? viewport.width - leftToRight : leftToRight;
    const radius =
      Math.min(cellWidth, cellHeight) *
      (LAYOUT.gridRadiusBase + LAYOUT.gridRadiusScale * (sizes.get(key) ?? 0));
    const y = pad + cellHeight * row + radius + LAYOUT.padding;
    return {
      key,
      x,
      y,
      radius,
      anchor: 0,
      bounds: {
        left: x - cellWidth / 2,
        right: x + cellWidth / 2,
        top: pad + cellHeight * row,
        bottom: pad + cellHeight * (row + 1),
      },
    };
  });

  return { viewport, direction: options.direction, clusters, fallback: true };
}

function boundsOf(region: Region, point: { x: number; y: number }): Box {
  return {
    left: point.x - region.halfWidth,
    right: point.x + region.halfWidth,
    top: point.y - region.radius,
    bottom: point.y + region.below,
  };
}

function clampRange(value: number, min: number, max: number): number {
  // A region wider than the field centres on it rather than inverting the range.
  if (min > max) return (min + max) / 2;
  return Math.min(max, Math.max(min, value));
}

function sameFrame(
  previous: SceneLayout | undefined,
  viewport: Viewport,
  direction: Direction
): previous is SceneLayout {
  return (
    previous !== undefined &&
    !previous.fallback &&
    previous.direction === direction &&
    previous.viewport.width === viewport.width &&
    previous.viewport.height === viewport.height
  );
}

function assertFinite(layout: SceneLayout): void {
  for (const cluster of layout.clusters) {
    if (![cluster.x, cluster.y, cluster.radius].every(Number.isFinite)) {
      throw new Error(`non-finite layout for ${cluster.key}`);
    }
  }
}
