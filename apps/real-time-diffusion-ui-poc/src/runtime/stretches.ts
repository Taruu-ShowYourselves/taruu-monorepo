/**
 * The bars' stretch (docs/RTD_ANIMATION.md §4): a live bars glyph breathes
 * (`ledger-bar-breathe`), each rect scaling about its own foot, and the
 * presenter shows it by reading each column a second time where the scale
 * moves the pixel from, laying what that read finds past the fades' gate
 * over the pixel. A column is one printed rect: its x-range padded by half
 * the gap to its neighbours, its foot, the top of the band it reads from -
 * a latent cell past the rect's top, cut at the lowest ink above it - its
 * delay in the breath's cascade and its ground. None where the glyph is not
 * printed (under a veil below the floor, a sheer's core, an empty reading)
 * and none a later cover meets at its peak. Pure.
 */

import {
  BREATHE,
  breathes,
  cascadeDelayMs,
  MARK_BOX,
  type LedgerMarkKind,
} from '@sync/civic/press/ledger-marks';
import { metaOf, type LoopSpec } from '../components';
import { loopAt } from '../engine/motion/loop';
import { walk, type Laid, type Rect } from '../layout';
import { strokesIn } from '../paint/instruments';
import type { Direction, Measurer } from '../text';
import { CSS_TIMING } from '../tokens';
import type { Ground } from './hit';
import { loopOfSpec } from './loops';
import { paintOrder } from './paint-order';

/** `ledger-bar-breathe` as a loop: scale 1 to its peak over a pass, eased in and out, alternate. */
export const BREATHE_LOOP: LoopSpec<'scale'> = {
  ms: BREATHE.ms,
  delayMs: 0,
  timing: CSS_TIMING.easeInOut,
  alternate: true,
  base: { scale: BREATHE.scale.from },
  frames: [{ at: 1, values: { scale: BREATHE.scale.to } }],
};

export interface StretchColumn {
  /** Its instrument's id, whose clock the breath runs on. */
  readonly id: string;
  readonly delayMs: number;
  /** Its x-range, its foot and the top of the band it reads from: model px, in the document. */
  readonly x0: number;
  readonly x1: number;
  readonly foot: number;
  readonly top: number;
  /**
   * Where a later cover across it begins below its top (its foot under the
   * ballot card): nothing moves from or to past it. Its foot where none.
   */
  readonly clip: number;
  /** The inks of the region it lies in: its paper is what the gate reads the moved pixel against. */
  readonly ground: Ground;
}

interface Bar {
  readonly x: number;
  readonly width: number;
  readonly top: number;
  readonly foot: number;
  readonly group: number;
}

/** A breathing glyph's printed rects laid in `rect`, left to right. */
const barsIn = (kind: LedgerMarkKind, value: number | null, rect: Rect): Bar[] => {
  const scale = rect.width / MARK_BOX.width;
  return strokesIn(kind, value, true)
    .flatMap(({ stroke, group }): Bar[] =>
      stroke.kind === 'rect'
        ? [
            {
              x: rect.x + stroke.x * scale,
              width: stroke.width * scale,
              top: rect.y + stroke.y * scale,
              foot: rect.y + (stroke.y + stroke.height) * scale,
              group,
            },
          ]
        : []
    )
    .sort((a, b) => a.x - b.x);
};

/** The top a bar's ink reaches at `scale` about its foot. */
const toppedAt = (bar: Bar, scale: number) => bar.foot - (bar.foot - bar.top) * scale;

/** What a breathing glyph laid in `rect` inks at its peak: its rect grown to its rects' tops at the breath's peak. */
export function peakReach(kind: LedgerMarkKind, value: number | null, rect: Rect): Rect {
  const top = Math.min(
    rect.y,
    ...barsIn(kind, value, rect).map((bar) => toppedAt(bar, BREATHE.scale.to))
  );
  return { ...rect, y: top, height: rect.y + rect.height - top };
}

/** Whether a box is a sheer paper: a fade of what lies under it, not a cover. */
const sheer = (box: Laid) => {
  const meta = metaOf(box.element);
  return meta?.role === 'paper' && meta.sheer !== undefined;
};

const meets = (a: Rect, b: Rect) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

/** A live breathing glyph's id, the one its clock runs on; else none. */
const breather = (box: Laid): string | null => {
  const meta = metaOf(box.element);
  return meta?.role === 'instrument' && meta.live && breathes(meta.kind)
    ? (box.element.id ?? `instrument@${box.rect.x},${box.rect.y}`)
    : null;
};

/**
 * Every column a live breathing glyph of `laid` stretches, in paint order
 * (`grid` is the model's bleed), and every live breathing glyph's id,
 * printed or not: the site's rects breathe from when they mount.
 */
export function stretchesOf(
  laid: Laid,
  measurer: Measurer,
  direction: Direction,
  grid: number
): { readonly ids: readonly string[]; readonly columns: readonly StretchColumn[] } {
  const ids = [...walk(laid)].flatMap((box) => {
    const id = breather(box);
    return id === null ? [] : [id];
  });
  const painted = paintOrder(laid, measurer, direction);
  const columns = painted.flatMap(({ box, ground }, at): StretchColumn[] => {
    const id = breather(box);
    const meta = metaOf(box.element);
    if (id === null || meta?.role !== 'instrument') return [];
    const bars = barsIn(meta.kind, meta.value, box.rect);
    return bars.flatMap((bar, k): StretchColumn[] => {
      const before = bars[k - 1];
      const after = bars[k + 1];
      const gapBefore = before ? bar.x - (before.x + before.width) : null;
      const gapAfter = after ? after.x - (bar.x + bar.width) : null;
      const x0 = bar.x - (gapBefore ?? gapAfter ?? 0) / 2;
      const x1 = bar.x + bar.width + (gapAfter ?? gapBefore ?? 0) / 2;
      const across = (rect: Rect) => rect.x < x1 && x0 < rect.x + rect.width;
      // The band reads a latent cell past the rect's top, cut at the lowest ink above it.
      const top = painted
        .slice(0, at)
        .flatMap(({ rects }) => rects)
        .filter((rect) => across(rect) && rect.y + rect.height <= bar.top)
        .reduce((cut, rect) => Math.max(cut, rect.y + rect.height), bar.top - grid);
      const peak = {
        x: x0,
        y: bar.foot - (bar.foot - top) * BREATHE.scale.to,
        width: x1 - x0,
        height: 0,
      };
      const band = { ...peak, height: bar.foot - peak.y };
      // The later covers over the band at its peak - a sheer is none, its
      // share falls per pixel: one across the column below the bar's top
      // clips it there, as the site's card lies over the rects' feet; any
      // other hides the column.
      const covers = painted
        .slice(at + 1)
        .flatMap(({ box: later, rects }) => (sheer(later) ? [] : rects))
        .filter((rect) => meets(rect, band));
      const clip = covers.reduce<number | null>(
        (bottom, rect) =>
          bottom !== null && rect.x <= x0 && rect.x + rect.width >= x1 && rect.y > bar.top
            ? Math.min(bottom, rect.y)
            : null,
        bar.foot
      );
      return clip === null
        ? []
        : [
            {
              id,
              delayMs: cascadeDelayMs(BREATHE.cascade, bar.group),
              x0,
              x1,
              foot: bar.foot,
              top,
              clip,
              ground,
            },
          ];
    });
  });
  return { ids, columns };
}

/** A column's scale `elapsed` ms after its instrument was first composed; 1 before its delay and under reduced motion. */
export const stretchScale = (delayMs: number, elapsed: number, reduced: boolean): number =>
  reduced || elapsed < delayMs
    ? BREATHE.scale.from
    : loopAt(loopOfSpec(BREATHE_LOOP), elapsed - delayMs).scale;

/** The span a column's ink may reach: its band at the breath's peak, down to its foot. */
export const columnReach = ({ foot, top }: StretchColumn): { top: number; bottom: number } => ({
  top: foot - (foot - top) * BREATHE.scale.to,
  bottom: foot,
});

/** Whether a column at `scale` is at rest: it moves nothing, and reads as it stands. */
export const atRest = (scale: number): boolean => scale <= BREATHE.scale.from;
