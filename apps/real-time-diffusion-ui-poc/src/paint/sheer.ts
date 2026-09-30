/**
 * Sheer papers (docs/RTD_ANIMATION.md §4): a paper the site lays
 * translucent over what is painted before it - at `alpha`, under two linear
 * ramps intersected that dissolve its edges - so what lies under it shows
 * at `1 − alpha h(x) v(y)`. The floor decides it box by box, as it decides a
 * veil: the guide lays no paper for it and prints each ink box painted
 * before it that it meets whole where the share at the box's centre is at
 * or above the floor, and not at all below it; the fades give the share
 * back per pixel. Pure.
 */

import { metaOf, type Sheer } from '../components';
import type { Laid, Rect } from '../layout';
import { prints } from './contract';
import { closes } from './inked';

/** A sheer as the page lays it: its index (1 on, in paint order), its box, its declaration, and where it paints. */
export interface SheerAt {
  readonly index: number;
  readonly rect: Rect;
  readonly sheer: Sheer;
  readonly order: number;
}

/** The sheers a laid tree lays, and every box's place in its paint order. */
export interface Sheers {
  readonly list: readonly SheerAt[];
  readonly order: ReadonlyMap<Laid, number>;
}

/** The share of what lies under a sheer that shows at a point: 1 off its box, `1 − alpha` in its core. */
export function sheerShare(
  { rect, sheer }: Pick<SheerAt, 'rect' | 'sheer'>,
  x: number,
  y: number
): number {
  const ramp = (inside: number, span: number, feather: number) =>
    feather > 0 ? Math.min(1, Math.max(0, inside / (feather * span))) : inside >= 0 ? 1 : 0;
  const h = ramp(Math.min(x - rect.x, rect.x + rect.width - x), rect.width, sheer.feather.x);
  const v = ramp(Math.min(y - rect.y, rect.y + rect.height - y), rect.height, sheer.feather.y);
  return 1 - sheer.alpha * h * v;
}

const meets = (a: Rect, b: Rect) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

const made = new WeakMap<Laid, Sheers>();

/** The sheers under `laid`, in the order the guide paints its boxes (each box, then its children). */
export function sheersOf(laid: Laid): Sheers {
  const known = made.get(laid);
  if (known) return known;
  const list: SheerAt[] = [];
  const order = new Map<Laid, number>();
  const visit = (box: Laid) => {
    const at = order.size;
    order.set(box, at);
    const meta = metaOf(box.element);
    if (meta?.role === 'paper' && meta.sheer)
      list.push({ index: list.length + 1, rect: box.rect, sheer: meta.sheer, order: at });
    box.children.forEach(visit);
  };
  visit(laid);
  const sheers = { list, order };
  made.set(laid, sheers);
  return sheers;
}

/** The last sheer painted after `rect`'s box that meets it: what it lies under. */
export function sheerOver(sheers: Sheers, box: Laid, rect: Rect = box.rect): SheerAt | null {
  const at = sheers.order.get(box);
  if (at === undefined) return null;
  let over: SheerAt | null = null;
  for (const sheer of sheers.list) if (sheer.order > at && meets(sheer.rect, rect)) over = sheer;
  return over;
}

/** Whether an ink box - one the guide draws whole, with no children of its own to decide - lies where its sheer leaves it under the floor. */
export function sheerHides(sheers: Sheers, box: Laid): boolean {
  if (sheers.list.length === 0 || (box.children.length > 0 && !closes(box))) return false;
  const over = sheerOver(sheers, box);
  if (!over) return false;
  const { x, y, width, height } = box.rect;
  return !prints(sheerShare(over, x + width / 2, y + height / 2));
}
