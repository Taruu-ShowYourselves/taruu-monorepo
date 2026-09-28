/**
 * Box tree -> the guide sketch of one frame (docs/REAL_TIME_DIFFUSION_UI.md
 * §7): the boxes under the frame's rect, drawn at model size in the two inks.
 * Marks and bars in the layout ink; rules, underlines and every glyph in the
 * glyph ink. The sketch is never shown; only the model's painting of it is.
 */

import { metaOf } from '../components';
import { walk, type Laid, type Rect } from '../layout';
import { fontKey, type Direction, type Line, type Measurer } from '../text';
import { press } from '../tokens';
import { GLYPH_INK, MARK_INK, PAPER, type DrawContext } from './contract';
import { drawMark } from './marks';

export interface PaintContext {
  readonly measurer: Measurer;
  readonly direction: Direction;
  /** Model px per site CSS px: what rules and underlines scale by. */
  readonly zoom: number;
}

const intersects = (a: Rect, b: Rect): boolean =>
  a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;

/** Where a line's visual left sits in its box, by the paragraph's alignment. */
function lineLeft(
  content: Rect,
  line: Line,
  align: 'start' | 'center' | 'end',
  direction: Direction
): number {
  const slack = content.width - line.width;
  const atEnd = (align === 'start') === (direction === 'rtl');
  if (align === 'center') return content.x + slack / 2;
  return atEnd ? content.x + slack : content.x;
}

function drawLines(
  context: DrawContext,
  laid: Laid,
  lines: readonly Line[],
  paint: PaintContext
): void {
  if (laid.element.kind !== 'text') return;
  const { content } = laid;
  const { lineHeight, textAlign = 'start' } = laid.element;
  const underline = press.rules.rule * paint.zoom;
  lines.forEach((line, index) => {
    const first = line.runs[0];
    if (!first) return;
    const size = Math.max(...line.runs.map((run) => run.font.sizePx));
    const { ascent, descent } = paint.measurer.metrics(first.font);
    const top = content.y + index * lineHeight;
    const baseline = top + (lineHeight - (ascent + descent) * size) / 2 + ascent * size;
    const left = lineLeft(content, line, textAlign, paint.direction);
    for (const run of line.runs) {
      context.font = fontKey(run.font);
      context.direction = run.level % 2 === 1 ? 'rtl' : 'ltr';
      context.fillText(run.text, left + run.x, baseline);
      if (run.key === 'stress') {
        context.fillRect(left + run.x, baseline + (descent * size) / 2, run.width, underline);
      }
    }
  });
}

/** The frame's sketch: paper, then every box under the frame in its ink. */
export function drawGuide(
  context: DrawContext,
  laid: Laid,
  frame: Rect,
  paint: PaintContext
): void {
  context.globalCompositeOperation = 'source-over';
  context.fillStyle = PAPER;
  context.fillRect(0, 0, frame.width, frame.height);
  context.globalCompositeOperation = 'multiply';
  context.textAlign = 'left';
  context.textBaseline = 'alphabetic';
  context.save();
  context.translate(-frame.x, -frame.y);
  for (const box of walk(laid)) {
    if (!intersects(box.rect, frame)) continue;
    const meta = metaOf(box.element);
    if (meta?.role === 'mark') {
      context.fillStyle = MARK_INK;
      context.strokeStyle = MARK_INK;
      drawMark(context, meta.symbol, box.rect);
    } else if (meta?.role === 'bar') {
      context.fillStyle = MARK_INK;
      context.fillRect(box.rect.x, box.rect.y, box.rect.width, box.rect.height);
    } else if (meta?.role === 'rule') {
      context.fillStyle = GLYPH_INK;
      context.fillRect(box.rect.x, box.rect.y, box.rect.width, box.rect.height);
    } else if (box.lines) {
      context.fillStyle = GLYPH_INK;
      drawLines(context, box, box.lines, paint);
    }
  }
  context.restore();
}
