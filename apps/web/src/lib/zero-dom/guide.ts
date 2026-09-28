/**
 * The sketch the model paints one zero-DOM page from (docs/ZERO_DOM.md §2-§5),
 * at model size, in two layers on one white sheet: the layout the model's
 * ControlNet follows (marks, rules) in the red channel, the glyphs it keeps in
 * the green channel. The sketch is never shown; only the model's painting of it is.
 */

import { ZERO_DOM_LIMITS, type AnswerSymbol } from './limits';
import type { Box, ModelFrame, Page } from './layout';

/** What the guide draws with: a 2D canvas context, on or off screen. */
export type DrawContext = Pick<
  CanvasRenderingContext2D,
  | 'arc'
  | 'beginPath'
  | 'closePath'
  | 'fill'
  | 'fillRect'
  | 'fillText'
  | 'lineTo'
  | 'moveTo'
  | 'stroke'
  | 'fillStyle'
  | 'globalCompositeOperation'
  | 'strokeStyle'
  | 'lineWidth'
  | 'lineJoin'
  | 'font'
  | 'direction'
  | 'textAlign'
  | 'textBaseline'
>;

export const PAPER = '#fff';
/** Multiplied onto white, magenta clears the green channel only: the glyph layer. */
export const GLYPH_INK = '#f0f';
/**
 * Blue clears both: marks and bars the ControlNet draws and the latent keeps,
 * so they stay solid on a plain-paper prompt.
 */
export const MARK_INK = '#00f';
const TAU = Math.PI * 2;

export const fontOf = (fontPx: number) =>
  `${ZERO_DOM_LIMITS.type.weight} ${fontPx}px Heebo, sans-serif`;

const polygon = (context: DrawContext, points: readonly (readonly [number, number])[]) => {
  context.beginPath();
  points.forEach(([x, y], index) => (index ? context.lineTo(x, y) : context.moveTo(x, y)));
  context.closePath();
  context.stroke();
};

const regular = (cx: number, cy: number, r: number, sides: number, turn: number) =>
  [...Array(sides).keys()].map(
    (k) =>
      [
        cx + r * Math.cos(turn + (TAU * k) / sides),
        cy + r * Math.sin(turn + (TAU * k) / sides),
      ] as const
  );

/** One neutral mark in its box: the shapes bench7 measured, outline or bars. */
export function drawMark(context: DrawContext, symbol: AnswerSymbol, box: Box): void {
  const { x, y, width: w, height: h } = box;
  const cx = x + w / 2;
  const cy = y + h / 2;
  const r = w / 2;
  context.lineWidth = w * ZERO_DOM_LIMITS.layout.stroke;
  context.lineJoin = 'miter';
  const bar = r / 3;
  switch (symbol) {
    case 'circle':
      context.beginPath();
      context.arc(cx, cy, r - context.lineWidth / 2, 0, TAU);
      context.stroke();
      return;
    case 'triangle':
      return polygon(context, [
        [cx, y],
        [x + w, y + h],
        [x, y + h],
      ]);
    case 'diamond':
      return polygon(context, [
        [cx, y],
        [x + w, cy],
        [cx, y + h],
        [x, cy],
      ]);
    case 'hexagon':
      return polygon(context, regular(cx, cy, r, 6, 0));
    case 'double-bar':
      context.fillRect(x, cy - bar * 1.5, w, bar);
      context.fillRect(x, cy + bar * 0.5, w, bar);
      return;
    case 'semicircle':
      context.beginPath();
      context.arc(cx, cy + r / 2, r, Math.PI, TAU);
      context.closePath();
      context.stroke();
      return;
    case 'three-dots':
      [-1, 0, 1].forEach((k) => {
        context.beginPath();
        context.arc(cx + k * r, cy, r / 2.2, 0, TAU);
        context.fill();
      });
      return;
    case 'wave': {
      context.beginPath();
      for (let i = 0; i <= 40; i += 1) {
        const px = x + (w * i) / 40;
        const py = cy + r * 0.45 * Math.sin((TAU * 1.5 * i) / 40);
        if (i) context.lineTo(px, py);
        else context.moveTo(px, py);
      }
      context.stroke();
      return;
    }
    case 'vertical-bars':
      context.fillRect(cx - bar * 1.5, y, bar, h);
      context.fillRect(cx + bar * 0.5, y, bar, h);
      return;
    case 'lens': {
      const offset = r / 2;
      context.beginPath();
      context.arc(cx - offset, cy, r, -Math.PI / 3, Math.PI / 3);
      context.stroke();
      context.beginPath();
      context.arc(cx + offset, cy, r, (2 * Math.PI) / 3, (4 * Math.PI) / 3);
      context.stroke();
      return;
    }
  }
}

/** The page as the model's sketch: paper, the marks in layout ink, the words in glyph ink. */
export function drawPage(
  context: DrawContext,
  frame: ModelFrame,
  page: Page,
  fontPx: number
): void {
  context.globalCompositeOperation = 'source-over';
  context.fillStyle = PAPER;
  context.fillRect(0, 0, frame.width, frame.height);
  context.globalCompositeOperation = 'multiply';
  context.font = fontOf(fontPx);
  context.direction = 'rtl';
  context.textAlign = 'right';
  context.textBaseline = 'alphabetic';
  context.fillStyle = MARK_INK;
  context.strokeStyle = MARK_INK;
  page.answers.forEach((answer) => drawMark(context, answer.symbol, answer.mark));
  page.bars.forEach(({ x, y, width, height }) => context.fillRect(x, y, width, height));
  context.fillStyle = GLYPH_INK;
  page.rail.forEach(({ x, y, width, height }) => context.fillRect(x, y, width, height));
  const text = ({ text: value, right, baseline, scale }: Page['lines'][number]) => {
    context.font = fontOf(fontPx * scale);
    context.fillText(value, right, baseline);
  };
  page.lines.forEach(text);
  page.answers.forEach((answer) => answer.lines.forEach(text));
}
