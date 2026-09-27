/**
 * Motion compensation (docs/SITE_DIFFUSION.md, Motion): showing a frame of a
 * page that has scrolled since it was captured. The page's flow moves with the
 * window scroll; surfaces pinned to the viewport (fixed, stuck sticky) move
 * however they moved. So one frame is drawn in pieces: the flow shifted by the
 * scroll since capture, each anchored surface cut out and drawn where it is
 * now, and the spot it left clipped out rather than dragged along. Pure.
 */

import type { Rect } from './ink-map';

export interface Scroll {
  readonly x: number;
  readonly y: number;
}

/** How the page stood when a frame's pixels were captured. */
export interface FramePose {
  /** The captured area, viewport px - the frame covers exactly this. */
  readonly visible: Rect;
  readonly scroll: Scroll;
  /** Anchored surfaces (fixed / sticky), viewport px, at capture. */
  readonly anchors: readonly Rect[];
}

/** The same page now: the scroll, and where each anchored surface is (null: gone). */
export interface PageNow {
  readonly scroll: Scroll;
  readonly anchors: readonly (Rect | null)[];
}

export interface Placement {
  /** Where the whole frame is drawn, viewport px: the flow, shifted. */
  readonly base: Rect;
  /** Where anchored surfaces were, shifted with the flow: not drawn from the base. */
  readonly holes: readonly Rect[];
  /** Each anchored surface: its pixels in the frame, and where to draw them now. */
  readonly patches: readonly { readonly source: Rect; readonly target: Rect }[];
}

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
  const shift = (rect: Rect): Rect => ({ ...rect, x: rect.x + dx, y: rect.y + dy });

  const patches = pose.anchors.flatMap((captured, index) => {
    const current = now.anchors[index];
    if (!current) return [];
    return [
      {
        source: {
          x: (captured.x - visible.x) * sx,
          y: (captured.y - visible.y) * sy,
          width: captured.width * sx,
          height: captured.height * sy,
        },
        target: { x: current.x, y: current.y, width: captured.width, height: captured.height },
      },
    ];
  });

  return { base: shift(visible), holes: pose.anchors.map(shift), patches };
}

/** A time-stamped scroll sample. */
export interface ScrollSample extends Scroll {
  readonly at: number;
}

/**
 * The scroll at time `at`: the last sample taken at or before it (the page
 * held that scroll until the next one). Samples are in time order; before the
 * first, the first.
 */
export function scrollAt(samples: readonly ScrollSample[], at: number): Scroll {
  let found = samples[0] ?? { x: 0, y: 0, at };
  for (const sample of samples) {
    if (sample.at > at) break;
    found = sample;
  }
  return { x: found.x, y: found.y };
}

/** Keeps the samples a pending frame could still ask about: none older than `horizonMs`. */
export function pruneSamples(
  samples: readonly ScrollSample[],
  now: number,
  horizonMs: number
): ScrollSample[] {
  const cutoff = now - horizonMs;
  const firstKept = samples.findIndex((sample) => sample.at >= cutoff);
  // Keep the one sample just before the horizon: it is the scroll *at* the horizon.
  return firstKept === -1 ? samples.slice(-1) : samples.slice(Math.max(0, firstKept - 1));
}
