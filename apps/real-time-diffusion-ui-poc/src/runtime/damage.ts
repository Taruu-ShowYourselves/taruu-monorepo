/**
 * Damage (docs/RTD_ENGINES.md §8a): what a recompose changed of a section's
 * sketch, as the boxes to repaint and the ink they cover before and after.
 * A section's digest is made of the rows compared here, so its key changes
 * exactly when a damage is found. Pure.
 */

import { metaOf, type Meta } from '../components';
import { walk, type Laid, type Rect } from '../layout';
import { subtreeInk } from '../paint/inked';
import type { Direction, Measurer } from '../text';
import { digest } from './frames';

/** What of a box's meta the sketch prints: all of it, but a choice's target and its posed press. */
const drawnOf = (meta: Meta | null): unknown =>
  meta?.role === 'choice' ? [meta.role, meta.states ?? '', meta.selected ?? false] : (meta ?? '');

/** What of one box the sketch depends on: its rect relative to the tree's root, its role's print, its words. */
export const paintRow = (box: Laid, root: Laid): string =>
  JSON.stringify([
    Math.round(box.rect.x - root.rect.x),
    Math.round(box.rect.y - root.rect.y),
    Math.round(box.rect.width),
    Math.round(box.rect.height),
    drawnOf(metaOf(box.element)),
    box.lines?.map((line) => line.runs.map((run) => `${run.key}:${run.text}`).join('')) ?? '',
  ]);

/** Everything a tree's paint depends on, as a digest of its rows in paint order. */
export const digestOf = (root: Laid): string =>
  digest([...walk(root)].map((box) => paintRow(box, root)).join('\n'));

/** A box of the tree before and the box at its place after. */
export interface Pair {
  readonly before: Laid;
  readonly after: Laid;
}

export type Damage =
  | { readonly kind: 'none' }
  /** The section's own frame moved or changed shape: it repaints whole. */
  | { readonly kind: 'reflow' }
  /** The lowest boxes whose rects hold over every change, none inside another. */
  | { readonly kind: 'boxes'; readonly roots: readonly Pair[] };

const sameShape = ({ before, after }: Pair): boolean =>
  before.element.kind === after.element.kind &&
  before.element.id === after.element.id &&
  before.children.length === after.children.length;

/**
 * What changed between a section's tree before and after, by structural
 * position: boxes are paired in paint order while their kind, id and child
 * count agree, and a pair that differs in its row or its shape is a change.
 * Each change is carried up to its lowest ancestor whose rect holds; the
 * section's own root there is a reflow.
 */
export function damageOf(before: Laid, after: Laid): Damage {
  const rows = (pair: Pair) => [paintRow(pair.before, before), paintRow(pair.after, after)];
  const rectHolds = (pair: Pair) => {
    const at = (box: Laid, root: Laid) =>
      [box.rect.x - root.rect.x, box.rect.y - root.rect.y, box.rect.width, box.rect.height]
        .map(Math.round)
        .join();
    return at(pair.before, before) === at(pair.after, after);
  };
  const roots: (readonly Pair[])[] = [];
  const visit = (path: readonly Pair[]) => {
    const pair = path[path.length - 1];
    if (!pair) return;
    const shaped = sameShape(pair);
    const [was, now] = rows(pair);
    if (!shaped || was !== now) {
      const held = path.map(rectHolds).lastIndexOf(true);
      roots.push(path.slice(0, held + 1));
    }
    if (!shaped) return;
    pair.before.children.forEach((child, index) => {
      const next = pair.after.children[index];
      if (next) visit([...path, { before: child, after: next }]);
    });
  };
  visit([{ before, after }]);
  if (roots.length === 0) return { kind: 'none' };
  if (roots.some((path) => path.length <= 1)) return { kind: 'reflow' };
  const tops = roots.filter(
    (path) =>
      !roots.some((other) => other.length < path.length && other.every((p, i) => path[i] === p))
  );
  const unique = [...new Map(tops.map((path) => [path[path.length - 1]?.before, path])).values()];
  return { kind: 'boxes', roots: unique.flatMap((path) => path.slice(-1)) };
}

/** The smallest rect holding every rect given; null for none. */
export function boundOf(rects: readonly Rect[]): Rect | null {
  if (rects.length === 0) return null;
  const left = Math.min(...rects.map((r) => r.x));
  const top = Math.min(...rects.map((r) => r.y));
  const right = Math.max(...rects.map((r) => r.x + r.width));
  const bottom = Math.max(...rects.map((r) => r.y + r.height));
  return { x: left, y: top, width: right - left, height: bottom - top };
}

/** What a damage's box inked before and inks after: the rect a patch must repaint. */
export const extentOf = (root: Pair, measurer: Measurer, direction: Direction): Rect | null =>
  boundOf([
    ...subtreeInk(root.before, measurer, direction),
    ...subtreeInk(root.after, measurer, direction),
  ]);

export interface PatchLimits {
  /** The latent grid: a patch's origin and sides are multiples of it. */
  readonly grid: number;
  readonly minSide: number;
  readonly maxSide: number;
  /** The widest band inside a patch's edge over which it blends into its base, model px. */
  readonly feather: number;
  /** The narrowest: under it the blend is a seam to the model's texture. */
  readonly minFeather: number;
}

/** How far each edge of a patch blends into its base, model px; none on the frame's own edges. */
export interface Feathers {
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
  readonly left: number;
}

export interface Patch {
  /** Where the patch lies, in its frame's px. */
  readonly rect: Rect;
  readonly feathers: Feathers;
}

/** How a frame of a damaged section is repainted. */
export type Repaint =
  /** Its sketch is the base's: the base is the new key's painting. */
  | { readonly kind: 'untouched' }
  | { readonly kind: 'patch'; readonly patch: Patch }
  | { readonly kind: 'whole' };

const UNTOUCHED: Repaint = { kind: 'untouched' };
const WHOLE: Repaint = { kind: 'whole' };

const snapDown = (value: number, grid: number) => Math.floor(value / grid) * grid;
const snapUp = (value: number, grid: number) => Math.ceil(value / grid) * grid;

const overlap = (a: Rect, b: Rect): boolean =>
  a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;

const within = (inner: Rect, outer: Rect): boolean =>
  inner.x >= outer.x &&
  inner.y >= outer.y &&
  inner.x + inner.width <= outer.x + outer.width &&
  inner.y + inner.height <= outer.y + outer.height;

const clampTo = (rect: Rect, bounds: Rect): Rect | null => {
  const x = Math.max(rect.x, bounds.x);
  const y = Math.max(rect.y, bounds.y);
  const right = Math.min(rect.x + rect.width, bounds.x + bounds.width);
  const bottom = Math.min(rect.y + rect.height, bounds.y + bounds.height);
  return right > x && bottom > y ? { x, y, width: right - x, height: bottom - y } : null;
};

const grow = ({ x, y, width, height }: Rect, by: number): Rect => ({
  x: x - by,
  y: y - by,
  width: width + 2 * by,
  height: height + 2 * by,
});

/**
 * A patch's side: the shapes the renderer keeps compiled - its smallest side
 * doubled until it holds the need - at most a side, at most the frame's.
 */
export function patchSide(need: number, frameSide: number, limits: PatchLimits): number {
  let side = limits.minSide;
  while (side < need && side < limits.maxSide) side *= 2;
  return Math.min(side, limits.maxSide, frameSide);
}

/** A span on one axis, [from, to). */
type Span = readonly [number, number];

/**
 * Where a patch's side lies on one axis: over [from, to), on the grid, each
 * edge in a gap - every ink span wholly inside it or wholly outside, and one
 * inside at least `margin` from an edge that is not the frame's - nearest
 * centred, at the smallest compiled shape that has such a place; the whole
 * frame's side when none has.
 */
function placeSpan(
  from: number,
  to: number,
  frameSide: number,
  inks: readonly Span[],
  margin: number,
  limits: PatchLimits
): Span {
  const start = snapDown(from, limits.grid);
  const end = snapUp(to, limits.grid);
  const fits = (at: number, side: number) =>
    inks.every(([a, b]) => {
      if (b <= at || a >= at + side) return true;
      if (a < at || b > at + side) return false;
      return (at === 0 || a - at >= margin) && (at + side === frameSide || at + side - b >= margin);
    });
  for (let side = patchSide(end - start, frameSide, limits); ; side *= 2) {
    const shape = Math.min(side, frameSide);
    const earliest = Math.max(0, end - shape);
    const latest = Math.min(frameSide - shape, start);
    const centred = snapDown((start + end - shape) / 2, limits.grid);
    const places: number[] = [];
    for (let at = earliest; at <= latest; at += limits.grid) places.push(at);
    places.sort((p, q) => Math.abs(p - centred) - Math.abs(q - centred));
    const place = places.find((at) => fits(at, shape));
    if (place !== undefined) return [place, place + shape];
    if (shape >= frameSide) return [0, frameSide];
  }
}

/**
 * How a frame of a damaged section repaints (docs/RTD_ENGINES.md §8a).
 * Untouched when no damage extent reaches it. Else a patch over the
 * extents, on the grid at a compiled shape, its edges placed in the gaps of
 * the ink - before or after - so none crosses them, each edge inside the
 * frame blending over the bare paper between it and the nearest ink inside,
 * at most the feather and at least the narrowest; its edges on the frame's
 * own edges do not blend. A patch that reaches the whole frame is a whole
 * repaint. `frame`, `extents` and `ink` are document px.
 */
export function repaintOf(
  frame: Rect,
  extents: readonly Rect[],
  ink: readonly Rect[],
  limits: PatchLimits
): Repaint {
  const bounds: Rect = { x: 0, y: 0, width: frame.width, height: frame.height };
  const local = (rect: Rect): Rect => ({ ...rect, x: rect.x - frame.x, y: rect.y - frame.y });
  const hit = boundOf(
    extents.flatMap((extent) => {
      const clamped = clampTo(local(extent), bounds);
      return clamped ? [clamped] : [];
    })
  );
  if (!hit) return UNTOUCHED;
  // Ink past the frame's edge is another frame's: the frame's edge bounds what a patch must hold.
  const marks = ink.flatMap((mark) => clampTo(local(mark), bounds) ?? []);
  const { feather, minFeather } = limits;
  const need = clampTo(grow(hit, feather), bounds) ?? hit;
  // Each axis placed against the ink the other axis's span reaches, until neither moves.
  let xs: Span = [need.x, need.x + need.width];
  let ys: Span = [need.y, need.y + need.height];
  const across = (span: Span, lo: (m: Rect) => number, hi: (m: Rect) => number) =>
    marks.filter((m) => hi(m) > span[0] && lo(m) < span[1]);
  for (let round = 0; round <= marks.length; round += 1) {
    const rows = across(
      xs,
      (m) => m.x,
      (m) => m.x + m.width
    ).map((m): Span => [m.y, m.y + m.height]);
    const nextY = placeSpan(need.y, need.y + need.height, frame.height, rows, minFeather, limits);
    const columns = across(
      nextY,
      (m) => m.y,
      (m) => m.y + m.height
    ).map((m): Span => [m.x, m.x + m.width]);
    const nextX = placeSpan(need.x, need.x + need.width, frame.width, columns, minFeather, limits);
    const settled =
      nextX[0] === xs[0] && nextX[1] === xs[1] && nextY[0] === ys[0] && nextY[1] === ys[1];
    xs = nextX;
    ys = nextY;
    if (settled) break;
  }
  const [x, right] = xs;
  const [y, bottom] = ys;
  if (right - x >= frame.width && bottom - y >= frame.height) return WHOLE;
  const rect: Rect = { x, y, width: right - x, height: bottom - y };
  const inside = marks.filter((mark) => overlap(mark, rect));
  if (inside.some((mark) => !within(mark, rect))) return WHOLE;
  // The paper between each edge and the nearest ink inside it.
  const room = (gap: (mark: Rect) => number) => Math.min(feather, ...inside.map(gap));
  const feathers: Feathers = {
    top: y > 0 ? room((mark) => mark.y - y) : 0,
    right: right < frame.width ? room((mark) => right - (mark.x + mark.width)) : 0,
    bottom: bottom < frame.height ? room((mark) => bottom - (mark.y + mark.height)) : 0,
    left: x > 0 ? room((mark) => mark.x - x) : 0,
  };
  const blends = [feathers.top, feathers.right, feathers.bottom, feathers.left].filter(
    (width, edge) => [y > 0, right < frame.width, bottom < frame.height, x > 0][edge]
  );
  if (blends.some((width) => width < minFeather)) return WHOLE;
  return { kind: 'patch', patch: { rect, feathers } };
}
