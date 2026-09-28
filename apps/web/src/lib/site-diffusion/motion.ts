/**
 * Motion compensation (docs/SITE_DIFFUSION.md, Motion): showing a frame of a
 * page that has scrolled since it was captured. The page's flow moves with the
 * window scroll; surfaces pinned to the viewport (fixed, stuck sticky) move
 * however they moved; a scroll container's content moves by its own scroll.
 * So one frame is drawn in pieces: the flow shifted by the scroll since
 * capture, each scrolled container's content where it moved to, each anchored
 * surface cut out and drawn where it is now, and the spot it left clipped out
 * rather than dragged along. The same motion moves any box measured now back
 * to where it stood when a frame was captured (`placerOf`, phase D). Pure.
 */

import type { Rect } from './ink-map';

export interface Scroll {
  readonly x: number;
  readonly y: number;
}

/** A scroll container as a frame saw it (docs/SITE_DIFFUSION.md §3a, phase D). */
export interface ScrollerPose {
  /** Its scrollport, viewport px: what moves when the container itself moves. */
  readonly box: Rect;
  /** The scrollport clipped by its ancestors': where its content shows. */
  readonly clip: Rect;
  readonly scroll: Scroll;
  /** The anchored surface it rides in (an index into the pose's anchors); null: the flow. */
  readonly anchor: number | null;
}

/** How the page stood when a frame's pixels were captured. */
export interface FramePose {
  /** The captured area, viewport px - the frame covers exactly this. */
  readonly visible: Rect;
  readonly scroll: Scroll;
  /** Anchored surfaces (fixed / sticky), viewport px, at capture. */
  readonly anchors: readonly Rect[];
  /** Scroll containers, in document order. */
  readonly scrollers?: readonly ScrollerPose[];
}

/** The same page now: the scroll, and where each anchored surface and scroll container is (null: gone). */
export interface PageNow {
  readonly scroll: Scroll;
  readonly anchors: readonly (Rect | null)[];
  readonly scrollers?: readonly (Omit<ScrollerPose, 'anchor'> | null)[];
}

/** Part of a frame drawn over the flow: its pixels at `source` (frame px), or nothing (null). */
export interface Piece {
  readonly target: Rect;
  readonly source: Rect | null;
}

export interface Placement {
  /** Where the whole frame is drawn, viewport px: the flow, shifted. */
  readonly base: Rect;
  /** Where anchored surfaces were, shifted with the flow: not drawn from the base. */
  readonly holes: readonly Rect[];
  /**
   * Drawn over the base in paint order - scroll containers in the flow, then
   * each anchored surface followed by the containers inside it. The last piece
   * a point falls in decides it; a piece with no source shows nothing there.
   */
  readonly pieces: readonly Piece[];
}

/** Field by field: a DOMRect's fields are accessors, which a spread would drop. */
const shift = (rect: Rect, dx: number, dy: number): Rect => ({
  x: rect.x + dx,
  y: rect.y + dy,
  width: rect.width,
  height: rect.height,
});

/** The overlap of two boxes; null when they do not overlap. */
export function intersect(a: Rect, b: Rect): Rect | null {
  const x = Math.max(a.x, b.x);
  const y = Math.max(a.y, b.y);
  const width = Math.min(a.x + a.width, b.x + b.width) - x;
  const height = Math.min(a.y + a.height, b.y + b.height) - y;
  return width > 0 && height > 0 ? { x, y, width, height } : null;
}

const moved = (a: Scroll, b: Scroll) => a.x !== b.x || a.y !== b.y;

export function placementOf(
  pose: FramePose,
  now: PageNow,
  frame: { width: number; height: number }
): Placement {
  const dx = pose.scroll.x - now.scroll.x;
  const dy = pose.scroll.y - now.scroll.y;
  const { visible } = pose;
  const sx = visible.width > 0 ? frame.width / visible.width : 0;
  const sy = visible.height > 0 ? frame.height / visible.height : 0;
  const inFrame = (rect: Rect): Rect => ({
    x: (rect.x - visible.x) * sx,
    y: (rect.y - visible.y) * sy,
    width: rect.width * sx,
    height: rect.height * sy,
  });

  const anchorPiece = (index: number): Piece[] => {
    const captured = pose.anchors[index];
    const current = now.anchors[index];
    if (!captured || !current) return [];
    return [
      {
        source: inFrame(captured),
        target: {
          x: current.x,
          y: current.y,
          width: captured.width,
          height: captured.height,
        },
      },
    ];
  };

  // A container that scrolled: nothing over its scrollport now, then its content where it was.
  const scrollerPieces = (then: ScrollerPose, index: number): Piece[] => {
    const later = now.scrollers?.[index];
    if (!later || !moved(then.scroll, later.scroll)) return [];
    const blank: Piece = { target: later.clip, source: null };
    // A surface over it (or inside it) then: its pixels are not the container's content.
    const covered = pose.anchors.some(
      (anchor, at) => at !== then.anchor && intersect(anchor, then.clip) !== null
    );
    if (covered) return [blank];
    const cx = later.box.x - then.box.x - (later.scroll.x - then.scroll.x);
    const cy = later.box.y - then.box.y - (later.scroll.y - then.scroll.y);
    const target = intersect(later.clip, shift(then.clip, cx, cy));
    return target ? [blank, { target, source: inFrame(shift(target, -cx, -cy)) }] : [blank];
  };

  const scrollers = pose.scrollers ?? [];
  const inside = (anchor: number | null) =>
    scrollers.flatMap((scroller, index) =>
      scroller.anchor === anchor ? scrollerPieces(scroller, index) : []
    );
  const pieces = [
    ...inside(null),
    ...pose.anchors.flatMap((_, index) => [...anchorPiece(index), ...inside(index)]),
  ];

  return {
    base: shift(visible, dx, dy),
    holes: pose.anchors.map((a) => shift(a, dx, dy)),
    pieces,
  };
}

/** `a` less `b`: at most four disjoint boxes. */
function minus(a: Rect, b: Rect): Rect[] {
  const overlap = intersect(a, b);
  if (!overlap) return [a];
  const parts: Rect[] = [];
  const bottom = a.y + a.height;
  const overlapBottom = overlap.y + overlap.height;
  if (overlap.y > a.y) parts.push({ ...a, height: overlap.y - a.y });
  if (overlapBottom < bottom)
    parts.push({ ...a, y: overlapBottom, height: bottom - overlapBottom });
  if (overlap.x > a.x)
    parts.push({
      x: a.x,
      y: overlap.y,
      width: overlap.x - a.x,
      height: overlap.height,
    });
  const right = a.x + a.width;
  const overlapRight = overlap.x + overlap.width;
  if (overlapRight < right) {
    parts.push({
      x: overlapRight,
      y: overlap.y,
      width: right - overlapRight,
      height: overlap.height,
    });
  }
  return parts;
}

/** `rect` less every box in `cut`, as disjoint boxes. */
export const subtract = (rect: Rect, cut: readonly Rect[]): Rect[] =>
  cut.reduce<Rect[]>((parts, hole) => parts.flatMap((part) => minus(part, hole)), [rect]);

/** Part of a frame to draw: `source` (frame px) stretched onto `target` (viewport px). */
export interface Drawn {
  readonly source: Rect;
  readonly target: Rect;
}

/**
 * What a placement draws, as disjoint parts - so a painter draws each once,
 * with no clip: each piece where no later piece covers it (a blank piece
 * draws nothing, and hides what is under it), then the base where no piece
 * and no hole is.
 */
export function drawnOf(placement: Placement, frame: { width: number; height: number }): Drawn[] {
  const mapped =
    (source: Rect, target: Rect) =>
    (part: Rect): Drawn => {
      const sx = source.width / target.width;
      const sy = source.height / target.height;
      return {
        target: part,
        source: {
          x: source.x + (part.x - target.x) * sx,
          y: source.y + (part.y - target.y) * sy,
          width: part.width * sx,
          height: part.height * sy,
        },
      };
    };
  const out: Drawn[] = [];
  const covered: Rect[] = [];
  for (let k = placement.pieces.length - 1; k >= 0; k -= 1) {
    const { source, target } = placement.pieces[k];
    if (source && target.width > 0 && target.height > 0) {
      out.push(...subtract(target, covered).map(mapped(source, target)));
    }
    covered.push(target);
  }
  const { base } = placement;
  if (base.width > 0 && base.height > 0) {
    const whole = { x: 0, y: 0, width: frame.width, height: frame.height };
    out.push(...subtract(base, [...placement.holes, ...covered]).map(mapped(whole, base)));
  }
  return out;
}

/** Scroll containers a placement follows: each has one piece that shows nothing. */
export const scrolledIn = (placement: Placement): number =>
  placement.pieces.filter((piece) => piece.source === null).length;

/**
 * What a node moves with (phase D): the window's scroll, or the outermost
 * anchored surface it is in, then each overflow-clipping element between -
 * whose scroll moves what it holds and whose scrollport clips it. A chain of
 * links, shared by every node inside the same ones.
 */
export interface Carrier<N> {
  readonly parent: Carrier<N> | null;
  /** The element this link adds; null for the window. */
  readonly node: N | null;
  readonly kind: 'window' | 'anchor' | 'scroll';
  /** A fixed surface: no ancestor's scrollport clips it. */
  readonly escapes: boolean;
}

export const WINDOW_CARRIER: Carrier<never> = {
  parent: null,
  node: null,
  kind: 'window',
  escapes: false,
};

/** The page's motion over time, as the DOM side keeps it. */
export interface MotionHistory<N> {
  windowScroll(at: number): Scroll;
  /** An element's scroll at `at`. */
  scroll(node: N, at: number): Scroll;
  /** An anchored surface's box at `at`; null when unknown. */
  anchor(node: N, at: number): Rect | null;
}

/** How far what `carrier` holds moved from `from` to `to`, viewport px. */
export function displacementOf<N>(
  carrier: Carrier<N>,
  history: MotionHistory<N>,
  from: number,
  to: number
): Scroll {
  const { node } = carrier;
  if (carrier.kind === 'window' || node === null) {
    const before = history.windowScroll(from);
    const after = history.windowScroll(to);
    return { x: before.x - after.x, y: before.y - after.y };
  }
  if (carrier.kind === 'anchor') {
    const before = history.anchor(node, from);
    const after = history.anchor(node, to);
    return before && after ? { x: after.x - before.x, y: after.y - before.y } : { x: 0, y: 0 };
  }
  const outer = carrier.parent ? displacementOf(carrier.parent, history, from, to) : { x: 0, y: 0 };
  const before = history.scroll(node, from);
  const after = history.scroll(node, to);
  return {
    x: outer.x - (after.x - before.x),
    y: outer.y - (after.y - before.y),
  };
}

/** Boxes measured now, as they stood at an earlier moment. */
export interface Placer<N> {
  /** `rect` (measured now) where it stood then, unclipped. */
  readonly moved: (carrier: Carrier<N>, rect: Rect) => Rect;
  /** ...and clipped by the scrollports that clipped it then; null: nothing of it showed. */
  readonly placed: (carrier: Carrier<N>, rect: Rect) => Rect | null;
  /** What `carrier`'s scrollports let show then; undefined: nothing clips it. */
  readonly clipOf: (carrier: Carrier<N>) => Rect | null | undefined;
}

/**
 * Moves boxes measured at `now` back to `at`: each by its carrier's
 * displacement, then clipped by its carrier's scrollports as they stood at
 * `at`. `scrollport` is an element's scrollport measured now. Memoised per
 * carrier: one placer per print.
 */
export function placerOf<N>(
  history: MotionHistory<N>,
  scrollport: (node: N) => Rect | null,
  at: number,
  now: number
): Placer<N> {
  const displacements = new Map<Carrier<N>, Scroll>();
  const clips = new Map<Carrier<N>, Rect | null | undefined>();
  const back = (carrier: Carrier<N>): Scroll => {
    let found = displacements.get(carrier);
    if (!found) {
      found = displacementOf(carrier, history, at, now);
      displacements.set(carrier, found);
    }
    return found;
  };
  const movedBack = (carrier: Carrier<N>, rect: Rect): Rect => {
    const { x, y } = back(carrier);
    return shift(rect, -x, -y);
  };
  const clipOf = (carrier: Carrier<N>): Rect | null | undefined => {
    if (clips.has(carrier)) return clips.get(carrier);
    let clip: Rect | null | undefined;
    if (carrier.kind === 'window' || !carrier.parent) clip = undefined;
    else if (carrier.kind === 'anchor') clip = carrier.escapes ? undefined : clipOf(carrier.parent);
    else {
      const outer = clipOf(carrier.parent);
      const port = carrier.node === null ? null : scrollport(carrier.node);
      const own = port ? movedBack(carrier.parent, port) : null;
      clip =
        outer === null || own === null ? null : outer === undefined ? own : intersect(outer, own);
    }
    clips.set(carrier, clip);
    return clip;
  };
  return {
    moved: movedBack,
    placed: (carrier, rect) => {
      const then = movedBack(carrier, rect);
      const clip = clipOf(carrier);
      return clip === undefined ? then : clip === null ? null : intersect(then, clip);
    },
    clipOf,
  };
}

/** A time-stamped scroll sample. */
export interface ScrollSample extends Scroll {
  readonly at: number;
}

/** The last sample taken at or before `at` (held until the next); before the first, the first. */
function sampleAt<S extends { readonly at: number }>(samples: readonly S[], at: number): S | null {
  let found = samples[0] ?? null;
  for (const sample of samples) {
    if (sample.at > at) break;
    found = sample;
  }
  return found;
}

/**
 * The scroll at time `at`: the last sample taken at or before it (the page
 * held that scroll until the next one). Samples are in time order; before the
 * first, the first.
 */
export function scrollAt(samples: readonly ScrollSample[], at: number): Scroll {
  const found = sampleAt(samples, at);
  return found ? { x: found.x, y: found.y } : { x: 0, y: 0 };
}

/** A time-stamped box: where an anchored surface was (null: not laid out). */
export interface RectSample {
  readonly at: number;
  readonly rect: Rect | null;
}

/** An anchored surface's box at `at`, read as `scrollAt` reads a scroll. */
export const rectAt = (samples: readonly RectSample[], at: number): Rect | null =>
  sampleAt(samples, at)?.rect ?? null;

/** Keeps the samples a pending frame could still ask about: none older than `horizonMs`. */
export function pruneSamples<S extends { readonly at: number }>(
  samples: readonly S[],
  now: number,
  horizonMs: number
): S[] {
  const cutoff = now - horizonMs;
  const firstKept = samples.findIndex((sample) => sample.at >= cutoff);
  // Keep the one sample just before the horizon: it is the scroll *at* the horizon.
  return firstKept === -1 ? samples.slice(-1) : samples.slice(Math.max(0, firstKept - 1));
}
