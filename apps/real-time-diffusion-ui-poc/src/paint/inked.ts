/**
 * What of the box tree puts ink on the guide sketch (./guide.ts `drawBox`),
 * light enough for the main thread: a box's own lines, or what its role
 * draws - a choice's standing fill or edge among them - and a veil below the
 * floor prints nothing under it. What does not ink is bare paper to the
 * model, which the handoff reads back where a lagging stage leaves a gap
 * (docs/RTD_ANIMATION.md §4).
 */

import { metaOf, type Meta } from '../components';
import type { Laid } from '../layout';
import { prints } from './contract';

/** The roles whose box the guide draws itself. */
const DRAWN: ReadonlySet<Meta['role']> = new Set<Meta['role']>([
  'fill',
  'country',
  'mark',
  'bar',
  'rule',
  'frame',
  'dot',
  'instrument',
  'plate',
  'picture',
]);

/** Whether a box inks its own place on the sketch, its children aside. */
export function inks(box: Laid): boolean {
  const meta = metaOf(box.element);
  if (meta?.role === 'choice') {
    const row = meta.selected ? meta.states?.selected : meta.states?.rest;
    if (row?.fill || row?.edge) return true;
  } else if (meta && DRAWN.has(meta.role)) return true;
  return box.lines !== null && box.lines.length > 0;
}

/** Whether nothing under a box prints: a veil below the floor. */
export const veiled = (box: Laid): boolean => {
  const meta = metaOf(box.element);
  return meta?.role === 'veil' && !prints(meta.alpha);
};

/** The inked extent under `box`, itself included: its first ink's top and its last's bottom. */
export function inkedSpan(box: Laid): { readonly top: number; readonly bottom: number } {
  if (veiled(box)) return { top: Infinity, bottom: -Infinity };
  const own = inks(box)
    ? { top: box.rect.y, bottom: box.rect.y + box.rect.height }
    : { top: Infinity, bottom: -Infinity };
  return box.children.map(inkedSpan).reduce(
    (span, child) => ({
      top: Math.min(span.top, child.top),
      bottom: Math.max(span.bottom, child.bottom),
    }),
    own
  );
}
