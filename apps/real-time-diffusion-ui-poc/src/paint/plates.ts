/**
 * The motif plates (docs/REAL_TIME_DIFFUSION_UI.md §13.7): the site's four
 * CSS pattern plates (`field.ts` MOTIF_PATTERNS) as strokes in the glyph
 * ink over the plate's box - a grid cut to the survey sheet's shape, the
 * ballot's crosses, the statute's set lines, the ledger's ruled columns.
 * Pitches in rem resolve at the CSS rem times `zoom`.
 */

import { MAP_PLATE_CUT, MOTIF_PATTERNS, type MotifKind } from '@sync/civic/press/field';
import type { Rect } from '../layout';
import { CSS_REM } from '../tokens';
import { GLYPH_INK, type DrawContext } from './contract';

function cut(context: DrawContext, box: Rect): void {
  context.beginPath();
  MAP_PLATE_CUT.forEach(([x, y], index) => {
    if (index) context.lineTo(box.x + x * box.width, box.y + y * box.height);
    else context.moveTo(box.x + x * box.width, box.y + y * box.height);
  });
  context.closePath();
  context.clip();
}

/** A plate's pattern over its box, the rem at `zoom`. */
export function drawPlate(context: DrawContext, kind: MotifKind, box: Rect, zoom: number): void {
  const pattern = MOTIF_PATTERNS[kind];
  const pitch = pattern.pitchRem * CSS_REM * zoom;
  const { x, y, width, height } = box;
  context.save();
  context.fillStyle = GLYPH_INK;
  context.strokeStyle = GLYPH_INK;
  if (kind === 'map') cut(context, box);
  switch (pattern.kind) {
    case 'grid': {
      const stroke = pattern.strokePx * zoom;
      for (let gy = y; gy < y + height; gy += pitch) context.fillRect(x, gy, width, stroke);
      for (let gx = x; gx < x + width; gx += pitch) context.fillRect(gx, y, stroke, height);
      break;
    }
    case 'crosses': {
      context.lineWidth = Math.max(1, pattern.strokeShare * pitch);
      context.beginPath();
      for (let cy = y; cy < y + height; cy += pitch) {
        for (let cx = x; cx < x + width; cx += pitch) {
          context.moveTo(cx, cy);
          context.lineTo(cx + pitch, cy + pitch);
          context.moveTo(cx + pitch, cy);
          context.lineTo(cx, cy + pitch);
        }
      }
      context.stroke();
      break;
    }
    case 'lines': {
      const stroke = pattern.strokePx * zoom;
      for (let ly = y; ly < y + height; ly += pitch) context.fillRect(x, ly, width, stroke);
      break;
    }
    case 'columns': {
      const stroke = pattern.strokePx * zoom;
      context.fillRect(x, y, width, stroke);
      for (let cx = x; cx < x + width; cx += pitch) context.fillRect(cx, y, stroke, height);
      break;
    }
  }
  context.restore();
}
