/**
 * Where a model texture's pixels go on the page now (docs/SITE_DIFFUSION.md
 * §3a, phase B). A texture was generated from a frame of the page as it stood
 * then (its pose); the print is of the page as it stands now. `placementOf`
 * says where the flow and each anchored surface moved; this turns that into
 * what the GPU model pass samples: viewport px → model px, per region. Where
 * nothing maps - past the frame's edge, or where an anchored surface was and
 * is no longer - the model contributes nothing and the page's own lightness
 * prints. Pure.
 */

import type { Rect } from './ink-map';
import { placementOf, type FramePose, type PageNow } from './motion';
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

export interface ModelWarp {
  /** The whole model frame: the page's flow, shifted by the scroll since. */
  readonly base: WarpRegion;
  /** Where anchored surfaces were, moved with the flow: nothing is sampled there... */
  readonly holes: readonly Rect[];
  /** ...except where an anchored surface is now: its own pixels, from where they were. */
  readonly patches: readonly WarpRegion[];
}

/**
 * The warp for a texture of `model` px generated from a frame posed `pose`,
 * printed over the page `now`; null when it has more anchored surfaces than
 * the model pass takes (no model lightness beats a wrong one).
 */
export function warpOf(pose: FramePose, now: PageNow, model: Size): ModelWarp | null {
  if (pose.anchors.length > SITE_DIFFUSION.printMaxAnchors) return null;
  if (model.width <= 0 || model.height <= 0) return null;
  // A 1 × 1 frame: patch sources come back as shares of the frame, 0-1.
  const { base, holes, patches } = placementOf(pose, now, { width: 1, height: 1 });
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
    patches: patches
      .filter(({ source, target }) => source.width > 0 && target.width > 0 && target.height > 0)
      .map(({ source, target }) => region(target, source)),
  };
}
