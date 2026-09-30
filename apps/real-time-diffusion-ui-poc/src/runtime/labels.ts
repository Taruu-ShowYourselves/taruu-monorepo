/**
 * The instruments' labels (docs/RTD_ANIMATION.md §4): a shimmering
 * instrument - the dots, the hatch, the tally - as the label map draws it,
 * each printed stroke in the document with its group and its own opacity;
 * and each group's phase at a time: the shimmer's value from its delay on,
 * none (-1: the stroke's own opacity) before it and under reduced motion.
 * Pure.
 */

import {
  cascadeDelayMs,
  MARK_BOX,
  SHIMMER,
  type LedgerMarkKind,
} from '@sync/civic/press/ledger-marks';
import type { FadeValue, LoopSpec } from '../components';
import { loopAt } from '../engine/motion/loop';
import type { Rect } from '../layout';
import { strokesIn } from '../paint/instruments';
import { CSS_TIMING } from '../tokens';
import type { LabelGlyph, LabelStroke } from './label-map';
import { loopOfSpec } from './loops';

/** Groups a labelled glyph holds: none, then each of the cascade's rules. */
export const LABEL_GROUPS = SHIMMER.cascade.length + 1;

/** `ledger-shimmer` as a loop: 1, the trough at half, 1, eased in and out. */
export const SHIMMER_LOOP: LoopSpec<FadeValue> = {
  ms: SHIMMER.ms,
  delayMs: 0,
  timing: CSS_TIMING.easeInOut,
  alternate: false,
  base: { alpha: 1 },
  frames: [{ at: SHIMMER.trough.at, values: { alpha: SHIMMER.trough.opacity } }],
};

/**
 * An instrument's printed strokes in the document, laid in `rect` as the
 * guide draws them, over `box` - what its fade covers. A shimmering
 * instrument draws circles and lines only; each keeps the line weight the
 * guide draws it at.
 */
export function labelGlyph(
  kind: LedgerMarkKind,
  value: number | null,
  rect: Rect,
  box: Rect
): LabelGlyph {
  const scale = rect.width / MARK_BOX.width;
  const half = (weight: number) => Math.max(1, weight * scale) / 2;
  const strokes = strokesIn(kind, value, true).flatMap(({ stroke, group }): LabelStroke[] => {
    const terms = { group, opacity: stroke.opacity };
    switch (stroke.kind) {
      case 'circle':
        return [
          {
            shape: 'circle',
            cx: rect.x + stroke.cx * scale,
            cy: rect.y + stroke.cy * scale,
            r: stroke.r * scale,
            filled: stroke.filled,
            half: stroke.filled ? 0 : half(stroke.weight),
            ...terms,
          },
        ];
      case 'line':
        return [
          {
            shape: 'segment',
            x1: rect.x + stroke.x1 * scale,
            y1: rect.y + stroke.y1 * scale,
            x2: rect.x + stroke.x2 * scale,
            y2: rect.y + stroke.y2 * scale,
            half: half(stroke.weight),
            ...terms,
          },
        ];
      // No shimmering instrument draws these.
      case 'rect':
      case 'polyline':
      case 'arc':
        return [];
    }
  });
  return { box, strokes };
}

/** Each group's phase `elapsed` ms after the glyph was first composed; every one none under reduced motion. */
export function labelPhases(elapsed: number, reduced: boolean): number[] {
  const loop = loopOfSpec(SHIMMER_LOOP);
  return Array.from({ length: LABEL_GROUPS }, (_, group) => {
    const delay = cascadeDelayMs(SHIMMER.cascade, group);
    return reduced || elapsed < delay ? -1 : loopAt(loop, elapsed - delay).alpha;
  });
}
