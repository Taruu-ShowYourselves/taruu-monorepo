/**
 * The two prints as a plan holds them apart (docs/FIGMA_PRINT.md §6, §7):
 * the collection each print's frames and mains bind, the variant property a
 * main carries its print in, and where a unit's layers lie on their page, so
 * a layer only the other print renders is told by its key. The planner writes
 * by them, the plugin prints and reads purity by them, the check judges by
 * them; this is their one copy. It reads nothing, so the plugin bundles it as
 * it is.
 */
import type { ComponentSpec, PrintName, RouteSpec } from './schema.mts';

/** The collection each print binds directly, by key (PlanBundle.collections); `satisfies` keeps it in step with `PrintName`. */
export const COLLECTION_OF = { design: 'bento', wire: 'bento-wire' } as const satisfies Record<PrintName, string>;

/** The variant property every main carries, valued by the print it is of. */
export const PRINT_AXIS = 'print';

export const isPrintName = (name: unknown): name is PrintName => typeof name === 'string' && Object.prototype.hasOwnProperty.call(COLLECTION_OF, name);

/** A node key below a unit's key, or null when the node is not the unit's: its root, a layer under it, or a pseudo-element of it. */
const belowOf = (key: string, prefix: string): string | null =>
  key === prefix || key.startsWith(`${prefix}/`) || key.startsWith(`${prefix}::`) ? key.slice(prefix.length) : null;

/** The page keys a key below its route key lies at or under: its own and each enclosing layer's, cut where a segment or a pseudo-element starts. */
function enclosing(below: string): readonly string[] {
  const keys: string[] = [];
  let key = '';
  for (const step of below.split(/(?=\/|::)/)) {
    if (step === '') continue;
    key += step;
    keys.push(key);
  }
  return keys;
}

/** Where a unit's layers lie on their page: the key their keys start with, the page key it stands for, and the elements only another print renders there. */
export interface Placement {
  readonly prefix: string;
  /** '' for a route frame; for a main, its source occurrence below the route key. */
  readonly at: string;
  readonly absent: ReadonlySet<string>;
}

/**
 * Whether a unit's node is a layer only another print renders: at or under
 * one of its page's absent elements. A node whose key the unit's prefix does
 * not start (a nested instance's layer, which its own main prints) is
 * another unit's, and never this one's stray.
 */
export function isStray(key: string, placement: Placement): boolean {
  const below = belowOf(key, placement.prefix);
  return below !== null && enclosing(placement.at + below).some((page) => placement.absent.has(page));
}

/**
 * Each unit's placement, by its key: a route frame's by its route key, a
 * main's by its variant key, on the page of the route frame its source
 * occurrence sits in. A main whose source no planned route holds has none.
 */
export function placementsOf(routes: readonly RouteSpec[], components: readonly ComponentSpec[]): ReadonlyMap<string, Placement> {
  const frames: readonly Placement[] = routes.map((route) => ({ prefix: route.key, at: '', absent: new Set(route.absent) }));
  const placements = new Map<string, Placement>(frames.map((frame) => [frame.prefix, frame] as const));
  for (const variant of components.flatMap((component) => component.variants)) {
    for (const frame of frames) {
      const at = belowOf(variant.source, frame.prefix);
      if (at === null) continue;
      placements.set(variant.key, { prefix: variant.key, at, absent: frame.absent });
      break;
    }
  }
  return placements;
}
