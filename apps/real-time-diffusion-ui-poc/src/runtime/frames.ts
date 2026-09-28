/**
 * The frame plan (docs/REAL_TIME_DIFFUSION_UI.md §7): a document as a column
 * of viewport-sized frames, planned per section, each a keyframe keyed by the
 * section's content digest. Pure.
 */

import type { Rect } from '../layout';
import type { Surface } from '../tokens';

export interface SectionSpan {
  readonly id: string;
  /** Document model px. */
  readonly y: number;
  readonly height: number;
  /** Everything the section's paint depends on. */
  readonly digest: string;
  readonly surface: Surface;
}

export interface FrameSize {
  readonly width: number;
  readonly height: number;
}

export interface PlannedFrame {
  readonly key: string;
  readonly section: string;
  readonly index: number;
  readonly surface: Surface;
  /** The frame's rect in document model px; the sketch is drawn from it. */
  readonly rect: Rect;
  /** The rows of the frame that are its section's: what the presenter shows of it. */
  readonly clip: { readonly top: number; readonly bottom: number };
}

/** FNV-1a: a short, stable digest for keys and noise phases. */
export const digest = (text: string): string => {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36);
};

/**
 * A section's frames, top to bottom, their origins on the latent grid (the
 * renderer crops the document's noise field there); a section shorter than a
 * frame still takes one. The key carries the section's offset within the grid
 * row too: the same content a few rows lower is a different sketch.
 */
export function planFrames(
  sections: readonly SectionSpan[],
  size: FrameSize,
  salt: string,
  grid: number
): PlannedFrame[] {
  return sections.flatMap((section) => {
    const top = Math.floor(section.y / grid) * grid;
    const bottom = Math.ceil(section.y + section.height);
    const count = Math.max(1, Math.ceil((bottom - top) / size.height));
    return Array.from({ length: count }, (_, index) => {
      const y = top + index * size.height;
      return {
        key: `${section.id}#${index}@${size.width}x${size.height}+${section.y - top}:${section.surface}:${section.digest}:${salt}`,
        section: section.id,
        index,
        surface: section.surface,
        rect: { x: 0, y, width: size.width, height: size.height },
        clip: { top: Math.max(y, section.y), bottom: Math.min(y + size.height, bottom) },
      };
    });
  });
}

const overlaps = (frame: PlannedFrame, top: number, bottom: number): boolean =>
  frame.clip.top < bottom && frame.clip.bottom > top;

/**
 * Frames in the order they are asked for: those under the viewport, nearest
 * its centre first; then ahead of the scroll direction, nearest first; then
 * behind.
 */
export function wanted(
  frames: readonly PlannedFrame[],
  viewportTop: number,
  viewportHeight: number,
  direction: 1 | -1
): PlannedFrame[] {
  const bottom = viewportTop + viewportHeight;
  const centre = viewportTop + viewportHeight / 2;
  const middle = (frame: PlannedFrame) => (frame.clip.top + frame.clip.bottom) / 2;
  const under = frames
    .filter((frame) => overlaps(frame, viewportTop, bottom))
    .sort((a, b) => Math.abs(middle(a) - centre) - Math.abs(middle(b) - centre));
  const ahead = frames
    .filter((frame) =>
      direction > 0 ? frame.clip.top >= bottom : frame.clip.bottom <= viewportTop
    )
    .sort((a, b) => Math.abs(middle(a) - centre) - Math.abs(middle(b) - centre));
  const behind = frames
    .filter((frame) => !under.includes(frame) && !ahead.includes(frame))
    .sort((a, b) => Math.abs(middle(a) - centre) - Math.abs(middle(b) - centre));
  return [...under, ...ahead, ...behind];
}
