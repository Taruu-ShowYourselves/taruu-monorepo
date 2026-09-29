/**
 * The motion engine's stagger (docs/RTD_ANIMATION.md §3, §4): each of `count`
 * items' delay, spread by its distance from where the stagger starts - GSAP's
 * `stagger` object, anime.js's `stagger()`, Motion's `stagger()`. `each` is
 * the step between neighbours; `amount` the whole spread, split along the
 * farthest distance; `from` the origin: the first, the centre, the last, the
 * edges inward, an index, or a seeded random order (pure: the same seed, the
 * same order); a `grid` of rows and columns measures distance in the grid,
 * along one `axis` or both; an `ease` bends the spread.
 */

import { linear, type Ease } from './easing';

export type StaggerFrom = 'start' | 'center' | 'end' | 'edges' | 'random' | number;

export interface StaggerOptions {
  readonly each?: number;
  readonly amount?: number;
  readonly from?: StaggerFrom;
  readonly grid?: readonly [rows: number, columns: number];
  readonly axis?: 'x' | 'y';
  readonly ease?: Ease;
  /** Added to every delay (anime.js's `start`, Motion's `startDelay`). */
  readonly start?: number;
  /** The seed of a random order. */
  readonly seed?: number;
}

/** mulberry32: a small seeded generator, so a random stagger is reproducible. */
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Where a line of `count` items starts, as an index (fractional for the centre of an even count). */
function lineOrigin(count: number, from: Exclude<StaggerFrom, 'edges' | 'random'>): number {
  if (typeof from === 'number') return Math.max(0, Math.min(count - 1, from));
  if (from === 'end') return count - 1;
  if (from === 'center') return (count - 1) / 2;
  return 0;
}

/** Where a grid starts, in columns and rows. */
function gridOrigin(
  count: number,
  [rows, columns]: readonly [number, number],
  from: Exclude<StaggerFrom, 'edges' | 'random'>
): { x: number; y: number } {
  const index = typeof from === 'number' || from === 'end' ? lineOrigin(count, from) : null;
  if (index !== null) return { x: index % columns, y: Math.floor(index / columns) };
  if (from === 'center') return { x: (Math.min(count, columns) - 1) / 2, y: (rows - 1) / 2 };
  return { x: 0, y: 0 };
}

/** A seeded shuffle of the start order: a random stagger, reproducible. */
function shuffled(count: number, seed: number): number[] {
  const random = seeded(seed);
  const order = Array.from({ length: count }, (_, i) => i);
  for (let i = count - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [order[i], order[j]] = [order[j] ?? j, order[i] ?? i];
  }
  return order;
}

/** The items' distances from the origin, in steps. */
function distancesOf(count: number, options: StaggerOptions): number[] {
  const from = options.from ?? 'start';
  if (from === 'random') return shuffled(count, options.seed ?? 0);
  if (from === 'edges') return Array.from({ length: count }, (_, i) => Math.min(i, count - 1 - i));
  const { grid } = options;
  if (!grid) {
    const origin = lineOrigin(count, from);
    return Array.from({ length: count }, (_, i) => Math.abs(i - origin));
  }
  const columns = Math.max(1, grid[1]);
  const origin = gridOrigin(count, [Math.max(1, grid[0]), columns], from);
  return Array.from({ length: count }, (_, i) => {
    const dx = (i % columns) - origin.x;
    const dy = Math.floor(i / columns) - origin.y;
    if (options.axis === 'x') return Math.abs(dx);
    if (options.axis === 'y') return Math.abs(dy);
    return Math.sqrt(dx * dx + dy * dy);
  });
}

/** Each item's delay, ms. */
export function stagger(count: number, options: StaggerOptions): number[] {
  if (count <= 0) return [];
  const distances = distancesOf(count, options);
  const farthest = Math.max(...distances);
  const total = options.amount ?? (options.each ?? 0) * farthest;
  const ease = options.ease ?? linear;
  const start = options.start ?? 0;
  return distances.map((distance) =>
    farthest === 0 ? start : start + ease(distance / farthest) * total
  );
}
