/** The ten neutral marks, drawn in their box: outline or bars (bench7). */

import type { Rect } from '../layout';
import { MARK_STROKE, type AnswerSymbol } from '../tokens';
import type { DrawContext } from './contract';

const TAU = Math.PI * 2;
/** Segments a wave is drawn with. */
const WAVE_STEPS = 40;
/** A wave's amplitude over the mark's radius, and its turns across the box. */
const WAVE_AMPLITUDE = 0.45;
const WAVE_TURNS = 1.5;
/** A dot's radius over the mark's radius. */
const DOT = 1 / 2.2;
/** A lens's arc offset over the radius, and each arc's half-angle. */
const LENS_OFFSET = 0.5;
const LENS_ARC = Math.PI / 3;
/** A bar's thickness over the radius; the two bars sit this many bars from the centre. */
const BAR_SHARE = 1 / 3;
const BAR_ABOVE = 1.5;
const BAR_BELOW = 0.5;
const HEXAGON_SIDES = 6;

const polygon = (context: DrawContext, points: readonly (readonly [number, number])[]) => {
  context.beginPath();
  points.forEach(([x, y], index) => {
    if (index) context.lineTo(x, y);
    else context.moveTo(x, y);
  });
  context.closePath();
  context.stroke();
};

const regular = (cx: number, cy: number, r: number, sides: number) =>
  [...Array(sides).keys()].map(
    (k) => [cx + r * Math.cos((TAU * k) / sides), cy + r * Math.sin((TAU * k) / sides)] as const
  );

export function drawMark(context: DrawContext, symbol: AnswerSymbol, box: Rect): void {
  const { x, y, width: w, height: h } = box;
  const cx = x + w / 2;
  const cy = y + h / 2;
  const r = w / 2;
  context.lineWidth = w * MARK_STROKE;
  context.lineJoin = 'miter';
  const bar = r * BAR_SHARE;
  switch (symbol) {
    case 'circle':
      context.beginPath();
      context.arc(cx, cy, r - context.lineWidth / 2, 0, TAU);
      context.stroke();
      return;
    case 'triangle':
      polygon(context, [
        [cx, y],
        [x + w, y + h],
        [x, y + h],
      ]);
      return;
    case 'diamond':
      polygon(context, [
        [cx, y],
        [x + w, cy],
        [cx, y + h],
        [x, cy],
      ]);
      return;
    case 'hexagon':
      polygon(context, regular(cx, cy, r, HEXAGON_SIDES));
      return;
    case 'double-bar':
      context.fillRect(x, cy - bar * BAR_ABOVE, w, bar);
      context.fillRect(x, cy + bar * BAR_BELOW, w, bar);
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
        context.arc(cx + k * r, cy, r * DOT, 0, TAU);
        context.fill();
      });
      return;
    case 'wave': {
      context.beginPath();
      for (let i = 0; i <= WAVE_STEPS; i += 1) {
        const px = x + (w * i) / WAVE_STEPS;
        const py = cy + r * WAVE_AMPLITUDE * Math.sin((TAU * WAVE_TURNS * i) / WAVE_STEPS);
        if (i) context.lineTo(px, py);
        else context.moveTo(px, py);
      }
      context.stroke();
      return;
    }
    case 'vertical-bars':
      context.fillRect(cx - bar * BAR_ABOVE, y, bar, h);
      context.fillRect(cx + bar * BAR_BELOW, y, bar, h);
      return;
    case 'lens': {
      const offset = r * LENS_OFFSET;
      context.beginPath();
      context.arc(cx - offset, cy, r, -LENS_ARC, LENS_ARC);
      context.stroke();
      context.beginPath();
      context.arc(cx + offset, cy, r, Math.PI - LENS_ARC, Math.PI + LENS_ARC);
      context.stroke();
      return;
    }
  }
}
