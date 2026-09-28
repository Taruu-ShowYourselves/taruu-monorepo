/**
 * The frame plan (docs/REAL_TIME_DIFFUSION_UI.md §7, §13.1): a viewport in
 * CSS px and a frame in model px are two things. The document is a grid of
 * frames across and down, planned per section: columns cut where the section
 * has nothing but paper and rules (a join carries no glyph, mark or bar), at a
 * lower frame scale where the floor allows and no cut exists, rows of the
 * viewport's height at most a model side tall. Each frame is a keyframe keyed
 * by the section's content digest. Pure.
 */

import type { Rect } from '../layout';
import type { Surface } from '../tokens';

/** What the reader sees, CSS px. */
export interface Viewport {
  readonly width: number;
  readonly height: number;
}

/** The model's grid for a viewport. */
export interface Grid {
  /** Model px per CSS px. */
  readonly scale: number;
  /** The document's model width. */
  readonly width: number;
  /** The viewport's model height. */
  readonly height: number;
  /** A frame's height: the viewport's, at most a model side. */
  readonly frameHeight: number;
}

export interface GridLimits {
  /** The latent grid, model px. */
  readonly grid: number;
  readonly minSide: number;
  readonly maxSide: number;
  /** Frames across at most (bench23: each is a pass and a join). */
  readonly acrossMax: number;
  /** Glyph ink height, model px, under which a frame may not be painted. */
  readonly inkFloor: number;
}

const snapDown = (value: number, grid: number) => Math.floor(value / grid) * grid;
const snapUp = (value: number, grid: number) => Math.ceil(value / grid) * grid;

/** The grid a viewport is painted on at a zoom. */
export function gridOf(viewport: Viewport, zoom: number, limits: GridLimits): Grid {
  const width = Math.min(
    limits.acrossMax * limits.maxSide,
    Math.max(limits.minSide, snapDown(viewport.width * zoom, limits.grid))
  );
  const scale = width / viewport.width;
  const height = snapUp(viewport.height * scale, limits.grid);
  return { scale, width, height, frameHeight: Math.min(limits.maxSide, height) };
}

export interface SectionSpan {
  readonly id: string;
  /** Document model px. */
  readonly y: number;
  readonly height: number;
  /** Everything the section's paint depends on. */
  readonly digest: string;
  readonly surface: Surface;
  /** Spans, in document model px across, that a join may not cut: glyphs, marks, bars. */
  readonly crossings: readonly (readonly [number, number])[];
  /** The smallest glyph's ink height in the section, model px; Infinity with none. */
  readonly smallestInk: number;
}

export interface FrameSize {
  readonly width: number;
  readonly height: number;
}

export interface PlannedFrame {
  readonly key: string;
  readonly section: string;
  readonly column: number;
  readonly row: number;
  readonly surface: Surface;
  /** The frame's rect in document model px; the sketch is drawn from it. */
  readonly rect: Rect;
  /** The sketch's size: the rect's, or smaller at a lower frame scale. */
  readonly paint: FrameSize;
  /** The rows of the frame that are its section's: what the presenter shows of it. */
  readonly clip: { readonly top: number; readonly bottom: number };
  /** A cut through a crossing: the section fit no other way (a defect the stats count). */
  readonly hard: boolean;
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

const crosses = (crossings: readonly (readonly [number, number])[], x: number) =>
  crossings.some(([from, to]) => from < x && x < to);

/**
 * A section's columns as [from, to) spans on the latent grid, each at most a
 * side wide, cut only where nothing crosses; null when no such cut exists.
 */
export function columnsOf(
  width: number,
  crossings: readonly (readonly [number, number])[],
  limits: Pick<GridLimits, 'grid' | 'maxSide'>
): (readonly [number, number])[] | null {
  const columns: (readonly [number, number])[] = [];
  let from = 0;
  while (width - from > limits.maxSide) {
    let cut: number | null = null;
    for (let x = from + limits.maxSide; x > from; x -= limits.grid) {
      if (!crosses(crossings, x)) {
        cut = x;
        break;
      }
    }
    if (cut === null) return null;
    columns.push([from, cut]);
    from = cut;
  }
  columns.push([from, width]);
  return columns;
}

interface Column {
  readonly span: readonly [number, number];
  readonly paintWidth: number;
  readonly hard: boolean;
}

/**
 * How a section is cut across: at its clear x's; else, when its smallest glyph
 * stays above the floor at the scale that fits the whole width in one frame,
 * one column at that lower scale; else hard cuts every side.
 */
function columnsFor(section: SectionSpan, width: number, limits: GridLimits): Column[] {
  const clear = columnsOf(width, section.crossings, limits);
  if (clear) return clear.map((span) => ({ span, paintWidth: span[1] - span[0], hard: false }));
  const lowered = limits.maxSide / width;
  if (section.smallestInk * lowered >= limits.inkFloor) {
    return [{ span: [0, width], paintWidth: limits.maxSide, hard: false }];
  }
  const hard: Column[] = [];
  for (let from = 0; from < width; from += limits.maxSide) {
    const to = Math.min(width, from + limits.maxSide);
    hard.push({ span: [from, to], paintWidth: to - from, hard: true });
  }
  return hard;
}

/**
 * A section's frames, top to bottom and across, their origins on the latent
 * grid (the renderer crops the document's noise field there); a section
 * shorter than a frame still takes one row. The key carries the section's
 * offset within the grid row too: the same content a few rows lower is a
 * different sketch.
 */
export function planFrames(
  sections: readonly SectionSpan[],
  grid: Grid,
  salt: string,
  limits: GridLimits
): PlannedFrame[] {
  return sections.flatMap((section) => {
    const top = snapDown(section.y, limits.grid);
    const bottom = Math.ceil(section.y + section.height);
    const rows = Math.max(1, Math.ceil((bottom - top) / grid.frameHeight));
    const columns = columnsFor(section, grid.width, limits);
    return Array.from({ length: rows }, (_, row) => {
      const y = top + row * grid.frameHeight;
      return columns.map((column, index): PlannedFrame => {
        const [from, to] = column.span;
        const width = to - from;
        const paintScale = column.paintWidth / width;
        const paint = {
          width: column.paintWidth,
          height: snapUp(grid.frameHeight * paintScale, limits.grid),
        };
        return {
          key: `${section.id}#${index}.${row}@${width}x${grid.frameHeight}+${section.y - top}:${section.surface}:${section.digest}:${salt}`,
          section: section.id,
          column: index,
          row,
          surface: section.surface,
          rect: { x: from, y, width, height: grid.frameHeight },
          paint,
          clip: { top: Math.max(y, section.y), bottom: Math.min(y + grid.frameHeight, bottom) },
          hard: column.hard,
        };
      });
    }).flat();
  });
}

const overlaps = (frame: PlannedFrame, top: number, bottom: number): boolean =>
  frame.clip.top < bottom && frame.clip.bottom > top;

/**
 * The frames worth holding, in the order they are asked for: those under the
 * viewport, nearest its centre first; then ahead of the scroll direction,
 * nearest first; then behind - at most `limit`, the frames the presenter can
 * hold, so a frame that would not be held is never ordered.
 */
export function wanted(
  frames: readonly PlannedFrame[],
  viewportTop: number,
  viewportHeight: number,
  direction: 1 | -1,
  limit: number = frames.length
): PlannedFrame[] {
  const bottom = viewportTop + viewportHeight;
  const centre = viewportTop + viewportHeight / 2;
  const middle = (frame: PlannedFrame) => (frame.clip.top + frame.clip.bottom) / 2;
  const nearest = (a: PlannedFrame, b: PlannedFrame) =>
    Math.abs(middle(a) - centre) - Math.abs(middle(b) - centre) || a.column - b.column;
  const under = frames.filter((frame) => overlaps(frame, viewportTop, bottom)).sort(nearest);
  const ahead = frames
    .filter((frame) =>
      direction > 0 ? frame.clip.top >= bottom : frame.clip.bottom <= viewportTop
    )
    .sort(nearest);
  const behind = frames
    .filter((frame) => !under.includes(frame) && !ahead.includes(frame))
    .sort(nearest);
  return [...under, ...ahead, ...behind].slice(0, Math.max(0, limit));
}
