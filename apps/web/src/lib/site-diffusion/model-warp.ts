/**
 * Where a model texture's pixels go on the page now (docs/SITE_DIFFUSION.md
 * §3a, phase B). A texture was generated from a frame of the page as it stood
 * then (its pose); the print is of the page as it stands now. `placementOf`
 * says where the flow, each scrolled container's content and each anchored
 * surface moved; this turns that into what the GPU model pass samples:
 * viewport px → model px, per region. Where nothing maps - past the frame's
 * edge, where an anchored surface was and is no longer, content scrolled into
 * view (phase D) - the model contributes nothing and the page prints as it is.
 * Pure.
 */

import type { Rect } from './ink-map';
import { placementOf, scrolledIn, type FramePose, type PageNow } from './motion';
import { SITE_DIFFUSION } from './params';

const f32 = Math.fround;

export interface Size {
  readonly width: number;
  readonly height: number;
}

/** A viewport region sampled from the model: model px = origin + (v - target) · scale - 1/2. */
export interface WarpRegion {
  readonly target: Rect;
  readonly origin: readonly [number, number];
  readonly scale: readonly [number, number];
}

/** A region where the layer maps nothing: a scroll container's content that was not in its frame. */
export interface BlankRegion {
  readonly target: Rect;
  readonly blank: true;
}

export type WarpPiece = WarpRegion | BlankRegion;

export const isBlank = (piece: WarpPiece): piece is BlankRegion => 'blank' in piece;

export interface ModelWarp {
  /** The whole model frame: the page's flow, shifted by the scroll since. */
  readonly base: WarpRegion;
  /** Where anchored surfaces were, moved with the flow: nothing is sampled there from the base... */
  readonly holes: readonly Rect[];
  /**
   * ...while the pieces, in paint order, decide every point they cover (the
   * last one wins): a scroll container's content where it moved, blank where
   * it scrolled into view, an anchored surface's own pixels from where they were.
   */
  readonly pieces: readonly WarpPiece[];
}

/** Pieces a warp may hold: every anchored surface, and two per scrolled container. */
export const MAX_PIECES = SITE_DIFFUSION.printMaxAnchors + 2 * SITE_DIFFUSION.printMaxScrolled;

/**
 * The warp for a texture of `model` px generated from a frame posed `pose`,
 * printed over the page `now`; null when it has more anchored surfaces or
 * scrolled containers than the model pass takes (no material beats a wrong one).
 */
export function warpOf(pose: FramePose, now: PageNow, model: Size): ModelWarp | null {
  if (pose.anchors.length > SITE_DIFFUSION.printMaxAnchors) return null;
  if (model.width <= 0 || model.height <= 0) return null;
  // A 1 × 1 frame: piece sources come back as shares of the frame, 0-1.
  const placement = placementOf(pose, now, { width: 1, height: 1 });
  if (scrolledIn(placement) > SITE_DIFFUSION.printMaxScrolled) return null;
  const { base, holes, pieces } = placement;
  if (base.width <= 0 || base.height <= 0) return null;
  const region = (target: Rect, source: Rect): WarpRegion => ({
    target,
    origin: [f32(source.x * model.width), f32(source.y * model.height)],
    scale: [
      f32((source.width * model.width) / target.width),
      f32((source.height * model.height) / target.height),
    ],
  });
  return {
    base: region(base, { x: 0, y: 0, width: 1, height: 1 }),
    holes,
    pieces: pieces.flatMap(({ source, target }): WarpPiece[] => {
      if (target.width <= 0 || target.height <= 0) return [];
      if (source === null) return [{ target, blank: true }];
      return source.width > 0 && source.height > 0 ? [region(target, source)] : [];
    }),
  };
}

/** Frame pixels `[x0, y0, x1, y1)`: a warp rectangle as the print tests it. */
export type PixelRange = readonly [number, number, number, number];

/**
 * The frame pixels whose centres fall in `rect` (viewport px), for a frame of
 * `size` px covering `visible` at `pxScale` viewport px per frame px (the
 * float32 value the GPU is given). Float64, once, on the CPU: every
 * implementation tests the same integers, so presence never depends on how a
 * device rounds.
 */
export function rangeOf(
  rect: Rect,
  visible: Rect,
  pxScale: readonly [number, number],
  size: Size
): PixelRange {
  const edge = (value: number, origin: number, scale: number, limit: number) =>
    scale > 0 ? Math.min(limit + 1, Math.max(-1, Math.ceil((value - origin) / scale - 0.5))) : -1;
  return [
    edge(rect.x, visible.x, pxScale[0], size.width),
    edge(rect.y, visible.y, pxScale[1], size.height),
    edge(rect.x + rect.width, visible.x, pxScale[0], size.width),
    edge(rect.y + rect.height, visible.y, pxScale[1], size.height),
  ];
}

/** The viewport px one frame px spans, as the GPU is given it (float32). */
export const pxScaleOf = (visible: Rect, size: Size): readonly [number, number] => [
  f32(visible.width / size.width),
  f32(visible.height / size.height),
];
