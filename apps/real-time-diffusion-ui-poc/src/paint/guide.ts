/**
 * Box tree -> the guide sketch of one frame (docs/REAL_TIME_DIFFUSION_UI.md
 * §7, §13.3): the boxes under the frame's rect, drawn at model size in the
 * three inks. Marks and bars in the layout ink; rules, frames, instruments,
 * plates and every glyph in the glyph ink (the layout channel is binary to
 * the ControlNet - a veiled plate painted at full weight - where the glyph
 * ink grades by coverage); stressed runs, red runs, red fills and pin heads
 * in the red - the site's `.stress` is its red. A card lays its own paper
 * first, so the field under it is gone. A fill is composed on a scratch
 * sheet with its glyphs punched out, then laid on the guide under multiply,
 * so the knockout's glyphs stay paper. A veil is a threshold: its subtree
 * prints whole in full ink at or above the floor and not at all below it,
 * since the model's ink is binary (bench29). The sketch is never shown; only
 * the model's painting of it is.
 */

import { press } from '@sync/design-tokens';
import { metaOf, stateRow, type Painted } from '../components';
import type { PaperInk } from '../tokens';
import { type Laid, type Rect } from '../layout';
import { fontKey, type Direction, type Line, type Measurer } from '../text';
import {
  GLYPH_INK,
  MARK_INK,
  PAPER,
  prints,
  RED_INK,
  type DrawContext,
  type SheetFactory,
} from './contract';
import { DESK_FRAME, ISRAEL_OUTLINE, OUTLINE_STROKE_PX } from '@sync/civic/press/israel-map';
import { drawInstrument } from './instruments';
import { drawMark } from './marks';
import { drawPicture, type Plate } from './pictures';
import { drawPlate } from './plates';

/**
 * What is painted beyond the tree: the choice printed in a state, and which
 * (§13.5; docs/RTD_ENGINES.md §2); the boxes left unprinted, an entrance's
 * rows under its before frame (docs/RTD_ANIMATION.md §4).
 */
export interface GuideState {
  readonly painted: Painted | null;
  readonly unprinted?: readonly string[];
}

export const AT_REST: GuideState = { painted: null };

/** How a hovered choice's subtree prints: its runs' ink, the underline under its lines. */
interface Variant {
  readonly ink: string | null;
  readonly underline: { readonly weight: number; readonly ink: string } | null;
}

const PLAIN: Variant = { ink: null, underline: null };

export interface PaintContext {
  readonly measurer: Measurer;
  readonly direction: Direction;
  /** Model px per site CSS px: what rules and underlines scale by. */
  readonly zoom: number;
  readonly sheet: SheetFactory;
  /** The picture plates by source, in the guide's ink; a plate not here prints as a hatch block. */
  readonly pictures?: ReadonlyMap<string, Plate>;
  /**
   * What the site's paper prints as inside a red knockout: bare (the default),
   * or the glyph ink on the ink paper, where the paper is the glyph ink (§13.3).
   */
  readonly paperInk?: PaperInk;
}

const INKS = { ink: GLYPH_INK, red: RED_INK } as const;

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
  paint: PaintContext,
  ink: string | null,
  underline: Variant['underline'] = null
): void {
  if (laid.element.kind !== 'text') return;
  const { content } = laid;
  const { lineHeight, textAlign = 'start' } = laid.element;
  lines.forEach((line, index) => {
    const first = line.runs[0];
    if (!first) return;
    const size = Math.max(...line.runs.map((run) => run.font.sizePx));
    const { ascent, descent } = paint.measurer.metrics(first.font);
    const top = content.y + index * lineHeight;
    const baseline = top + (lineHeight - (ascent + descent) * size) / 2 + ascent * size;
    const left = lineLeft(content, line, textAlign, paint.direction);
    for (const run of line.runs) {
      // Inside a knockout every run punches paper; elsewhere a red or a stressed run prints in the drum.
      const red = run.key === 'red' || run.key === 'stress';
      context.fillStyle = ink ?? (red ? RED_INK : GLYPH_INK);
      context.font = fontKey(run.font);
      context.direction = run.level % 2 === 1 ? 'rtl' : 'ltr';
      context.fillText(run.text, left + run.x, baseline);
    }
    if (underline) {
      // The site's underline: at the line's foot, the line's width.
      context.fillStyle = underline.ink;
      context.fillRect(left, top + lineHeight - underline.weight, line.width, underline.weight);
    }
  });
}

/** The block a picture prints as before its plate is read: the statute's set lines. */
const HATCH = 'statute';

const TAU = Math.PI * 2;
const QUARTER = TAU / 4;

/** A rounded rect's path, its radius held to half the shorter side (a pill). */
const rounded = (context: DrawContext, { x, y, width, height }: Rect, radius: number) => {
  const r = Math.min(radius, width / 2, height / 2);
  context.beginPath();
  context.moveTo(x + r, y);
  context.lineTo(x + width - r, y);
  context.arc(x + width - r, y + r, r, -QUARTER, 0);
  context.lineTo(x + width, y + height - r);
  context.arc(x + width - r, y + height - r, r, 0, QUARTER);
  context.lineTo(x + r, y + height);
  context.arc(x + r, y + height - r, r, QUARTER, 2 * QUARTER);
  context.lineTo(x, y + r);
  context.arc(x + r, y + r, r, 2 * QUARTER, 3 * QUARTER);
  context.closePath();
};

/** A frame's outline inside its rect: four rules, or one stroke when the site rounds it. */
const outline = (context: DrawContext, rect: Rect, weight: number, radius = 0) => {
  if (radius <= 0) {
    const { x, y, width, height } = rect;
    context.fillRect(x, y, width, weight);
    context.fillRect(x, y + height - weight, width, weight);
    context.fillRect(x, y, weight, height);
    context.fillRect(x + width - weight, y, weight, height);
    return;
  }
  const inset = weight / 2;
  rounded(
    context,
    {
      x: rect.x + inset,
      y: rect.y + inset,
      width: rect.width - weight,
      height: rect.height - weight,
    },
    radius - inset
  );
  context.lineWidth = weight;
  context.stroke();
};

/** Paper over a rect: laid under source-over, so the field beneath is gone, then back to the inks. */
const cover = (context: DrawContext, rect: Rect, radius = 0) => {
  context.globalCompositeOperation = 'source-over';
  context.fillStyle = PAPER;
  if (radius > 0) {
    rounded(context, rect, radius);
    context.fill();
  } else context.fillRect(rect.x, rect.y, rect.width, rect.height);
  context.globalCompositeOperation = 'multiply';
};

/**
 * One box and, unless it is a fill, its children. A veil under the floor is
 * not drawn at all; one at or above it prints whole, its nested veils judged
 * on their own share, so a printed reading keeps its label (bench29). The
 * hovered choice prints its hover (§13.5), a choice at rest its rest row: a
 * fill with its subtree punched to paper, else its edge rule, and its runs'
 * ink and underline down its subtree.
 */
function drawBox(
  context: DrawContext,
  box: Laid,
  frame: Rect,
  paint: PaintContext,
  state: GuideState,
  variant: Variant
): void {
  if (!intersects(box.rect, frame)) return;
  if (box.element.id !== undefined && state.unprinted?.includes(box.element.id)) return;
  const meta = metaOf(box.element);
  const { rect } = box;
  if (meta?.role === 'veil' && !prints(meta.alpha)) return;
  if (meta?.role === 'choice') {
    const painted =
      state.painted !== null && state.painted.id === box.element.id ? state.painted.state : null;
    // The keyboard's focus prints the site's ring around the box, whatever the sheet says.
    if (painted === 'focus') drawRing(context, rect, paint);
    const row = painted
      ? stateRow(meta.states, painted)
      : meta.selected
        ? meta.states?.selected
        : meta.states?.rest;
    if (row?.fill) {
      drawFill(context, box, INKS[row.fill.ink], paint, row.fill.radius);
      return;
    }
    if (row?.edge) {
      const { weight, side } = row.edge;
      context.fillStyle = INKS[row.edge.ink];
      if (side === 'below')
        context.fillRect(rect.x, rect.y + rect.height - weight, rect.width, weight);
      else {
        const x = paint.direction === 'rtl' ? rect.x + rect.width - weight : rect.x;
        context.fillRect(x, rect.y, weight, rect.height);
      }
    }
    if (row) {
      const ink = row.ink ? INKS[row.ink] : variant.ink;
      variant = {
        ink,
        underline: row.underline
          ? { weight: row.underline.weight, ink: INKS[row.underline.ink ?? row.ink ?? 'ink'] }
          : variant.underline,
      };
    }
  }
  if (meta?.role === 'fill') {
    drawFill(context, box, INKS[meta.ink], paint, meta.radius);
    return;
  }
  if (meta?.role === 'country') {
    drawCountry(context, rect, paint.zoom);
    return;
  }
  if (meta?.role === 'mark') {
    context.fillStyle = MARK_INK;
    context.strokeStyle = MARK_INK;
    drawMark(context, meta.symbol, rect);
  } else if (meta?.role === 'bar') {
    context.fillStyle = MARK_INK;
    context.fillRect(rect.x, rect.y, rect.width, rect.height);
  } else if (meta?.role === 'rule') {
    context.fillStyle = GLYPH_INK;
    context.fillRect(rect.x, rect.y, rect.width, rect.height);
  } else if (meta?.role === 'frame') {
    if (meta.opaque) cover(context, rect, meta.radius);
    context.fillStyle = GLYPH_INK;
    context.strokeStyle = GLYPH_INK;
    outline(context, rect, meta.weight, meta.radius);
  } else if (meta?.role === 'paper') {
    cover(context, rect);
  } else if (meta?.role === 'dot') {
    context.fillStyle = INKS[meta.ink];
    context.beginPath();
    context.arc(rect.x + rect.width / 2, rect.y + rect.height / 2, rect.width / 2, 0, TAU);
    context.fill();
  } else if (meta?.role === 'instrument') {
    drawInstrument(context, meta.kind, meta.value, rect);
  } else if (meta?.role === 'plate') {
    drawPlate(context, meta.kind, rect, paint.zoom);
  } else if (meta?.role === 'picture') {
    const plate = paint.pictures?.get(meta.src);
    if (plate) drawPicture(context, plate, rect);
    else drawPlate(context, HATCH, rect, paint.zoom);
  } else if (box.lines) {
    drawLines(context, box, box.lines, paint, variant.ink, variant.underline);
  }
  for (const child of box.children) drawBox(context, child, frame, paint, state, variant);
}

/**
 * A knockout: the fill on a scratch sheet, every glyph and rule under it
 * punched out (`destination-out`), the sheet laid on the guide under multiply.
 * On the ink paper a red fill's glyphs and rules print in the glyph ink over
 * it instead (multiplied onto the fill: G and B cleared), the site's paper
 * label on its red band; a glyph-ink fill still punches, to the ink paper.
 */
/**
 * The site's focus ring (`:focus-visible`: the ring outside its offset, both
 * in site px) around a box, in the glyph ink: the press prints no blue.
 */
function drawRing(context: DrawContext, rect: Rect, paint: PaintContext): void {
  const weight = press.focus.ring * paint.zoom;
  const offset = press.focus.offset * paint.zoom;
  const x = rect.x - offset - weight;
  const y = rect.y - offset - weight;
  const width = rect.width + 2 * (offset + weight);
  const height = rect.height + 2 * (offset + weight);
  context.fillStyle = GLYPH_INK;
  context.fillRect(x, y, width, weight);
  context.fillRect(x, y + height - weight, width, weight);
  context.fillRect(x, y, weight, height);
  context.fillRect(x + width - weight, y, weight, height);
}

function drawFill(
  context: DrawContext,
  box: Laid,
  ink: string,
  paint: PaintContext,
  radius = 0
): void {
  const { x, y, width, height } = box.rect;
  const sheet = paint.sheet(Math.ceil(width), Math.ceil(height));
  const scratch = sheet.context;
  scratch.textAlign = 'left';
  scratch.textBaseline = 'alphabetic';
  scratch.globalCompositeOperation = 'source-over';
  scratch.fillStyle = ink;
  if (radius > 0) {
    rounded(scratch, { x: 0, y: 0, width, height }, radius);
    scratch.fill();
  } else scratch.fillRect(0, 0, width, height);
  const printed = ink === RED_INK && paint.paperInk === 'glyph';
  scratch.globalCompositeOperation = printed ? 'multiply' : 'destination-out';
  const paper = printed ? GLYPH_INK : PAPER;
  scratch.save();
  scratch.translate(-x, -y);
  const punch = (inner: Laid) => {
    const meta = metaOf(inner.element);
    if (meta?.role === 'rule') {
      scratch.fillStyle = paper;
      scratch.fillRect(inner.rect.x, inner.rect.y, inner.rect.width, inner.rect.height);
    } else if (inner.lines) drawLines(scratch, inner, inner.lines, paint, paper);
    for (const child of inner.children) punch(child);
  };
  for (const child of box.children) punch(child);
  scratch.restore();
  context.drawImage(sheet.image, x, y);
}

/**
 * The country: the Israel outline (`ISRAEL_OUTLINE`) fitted to its box from
 * the desk's frame, one closed stroke in the layout ink at the site's
 * non-scaling width; its paper-box fill is paper here.
 */
function drawCountry(context: DrawContext, rect: Rect, zoom: number): void {
  const scale = Math.min(rect.width / DESK_FRAME.width, rect.height / DESK_FRAME.height);
  context.strokeStyle = MARK_INK;
  context.lineWidth = OUTLINE_STROKE_PX * zoom;
  context.lineJoin = 'round';
  context.beginPath();
  ISRAEL_OUTLINE.forEach((point, index) => {
    const x = rect.x + (point.x - DESK_FRAME.minX) * scale;
    const y = rect.y + (point.y - DESK_FRAME.minY) * scale;
    if (index === 0) context.moveTo(x, y);
    else context.lineTo(x, y);
  });
  context.closePath();
  context.stroke();
}

/** The frame's sketch: paper, then every box under the frame in its ink, the hovered choice in its hover. */
export function drawGuide(
  context: DrawContext,
  laid: Laid,
  frame: Rect,
  paint: PaintContext,
  state: GuideState = AT_REST
): void {
  context.globalCompositeOperation = 'source-over';
  context.fillStyle = PAPER;
  context.fillRect(0, 0, frame.width, frame.height);
  context.globalCompositeOperation = 'multiply';
  context.textAlign = 'left';
  context.textBaseline = 'alphabetic';
  context.save();
  context.translate(-frame.x, -frame.y);
  drawBox(context, laid, frame, paint, state, PLAIN);
  context.restore();
}
