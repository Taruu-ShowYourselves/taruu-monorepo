/**
 * The ledger's instruments (docs/REAL_TIME_DIFFUSION_UI.md §13.7): the same
 * strokes the readable site draws as SVG (`ledger-marks`), drawn on the guide
 * in the glyph ink, scaled from the instrument box to the element's box. A
 * stroke's opacity is a threshold (bench29): at or above the veil floor it
 * prints in full ink, below it not at all.
 */

import {
  instrument,
  MARK_BOX,
  type LedgerMarkKind,
  type Stroke,
} from '@sync/civic/press/ledger-marks';
import type { Rect } from '../layout';
import { GLYPH_INK, prints, type DrawContext } from './contract';

const TAU = Math.PI * 2;
/** A gauge's sweep starts at twelve o'clock. */
const TWELVE = -TAU / 4;

function drawStroke(context: DrawContext, stroke: Stroke, scale: number): void {
  if (!prints(stroke.opacity)) return;
  context.fillStyle = GLYPH_INK;
  context.strokeStyle = GLYPH_INK;
  context.lineWidth = Math.max(1, stroke.weight * scale);
  switch (stroke.kind) {
    case 'rect':
      if (stroke.filled) {
        context.fillRect(
          stroke.x * scale,
          stroke.y * scale,
          stroke.width * scale,
          stroke.height * scale
        );
      } else {
        context.beginPath();
        context.moveTo(stroke.x * scale, stroke.y * scale);
        context.lineTo((stroke.x + stroke.width) * scale, stroke.y * scale);
        context.lineTo((stroke.x + stroke.width) * scale, (stroke.y + stroke.height) * scale);
        context.lineTo(stroke.x * scale, (stroke.y + stroke.height) * scale);
        context.closePath();
        context.stroke();
      }
      return;
    case 'circle':
      context.beginPath();
      context.arc(stroke.cx * scale, stroke.cy * scale, stroke.r * scale, 0, TAU);
      if (stroke.filled) context.fill();
      else context.stroke();
      return;
    case 'line':
      context.beginPath();
      context.moveTo(stroke.x1 * scale, stroke.y1 * scale);
      context.lineTo(stroke.x2 * scale, stroke.y2 * scale);
      context.stroke();
      return;
    case 'polyline':
      context.beginPath();
      stroke.points.forEach(([x, y], index) => {
        if (index) context.lineTo(x * scale, y * scale);
        else context.moveTo(x * scale, y * scale);
      });
      context.stroke();
      return;
    case 'arc':
      if (stroke.share <= 0) return;
      context.beginPath();
      context.arc(
        stroke.cx * scale,
        stroke.cy * scale,
        stroke.r * scale,
        TWELVE,
        TWELVE + TAU * Math.min(1, stroke.share)
      );
      context.stroke();
      return;
  }
}

/** One instrument for one reading, in its box. */
export function drawInstrument(
  context: DrawContext,
  kind: LedgerMarkKind,
  value: number | null,
  box: Rect
): void {
  const scale = box.width / MARK_BOX.width;
  context.save();
  context.translate(box.x, box.y);
  context.lineJoin = 'miter';
  for (const stroke of instrument(kind, value)) drawStroke(context, stroke, scale);
  context.restore();
}
