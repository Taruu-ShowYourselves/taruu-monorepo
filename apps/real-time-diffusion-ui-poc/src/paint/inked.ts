/**
 * What of the box tree puts ink on the guide sketch (./guide.ts `drawBox`),
 * light enough for the main thread: a box's own lines, or what its role
 * draws - a choice's standing fill or edge among them - and a veil below the
 * floor prints nothing under it. What does not ink is bare paper to the
 * model, which the handoff reads back where a lagging stage leaves a gap
 * (docs/RTD_ANIMATION.md §4).
 */

import { metaOf, type Meta } from '../components';
import type { Laid, Rect } from '../layout';
import type { Direction, Line, Measurer } from '../text';
import { prints } from './contract';

/** The roles whose box the guide draws itself. */
const DRAWN: ReadonlySet<Meta['role']> = new Set<Meta['role']>([
  'fill',
  'country',
  'mark',
  'bar',
  'rule',
  'frame',
  'dot',
  'instrument',
  'plate',
  'picture',
]);

/** A choice's standing row: its selected row when composed selected, else its rest. */
const standing = (meta: Extract<Meta, { role: 'choice' }>) =>
  meta.selected ? meta.states?.selected : meta.states?.rest;

/** Whether a box inks its own place on the sketch, its children aside. */
export function inks(box: Laid): boolean {
  const meta = metaOf(box.element);
  if (meta?.role === 'choice') {
    const row = standing(meta);
    if (row?.fill || row?.edge) return true;
  } else if (meta && DRAWN.has(meta.role)) return true;
  return box.lines !== null && box.lines.length > 0;
}

/** Whether nothing under a box prints: a veil below the floor. */
export const veiled = (box: Laid): boolean => {
  const meta = metaOf(box.element);
  return meta?.role === 'veil' && !prints(meta.alpha);
};

/** The inked extent under `box`, itself included: its first ink's top and its last's bottom. */
export function inkedSpan(box: Laid): { readonly top: number; readonly bottom: number } {
  if (veiled(box)) return { top: Infinity, bottom: -Infinity };
  const own = inks(box)
    ? { top: box.rect.y, bottom: box.rect.y + box.rect.height }
    : { top: Infinity, bottom: -Infinity };
  return box.children.map(inkedSpan).reduce(
    (span, child) => ({
      top: Math.min(span.top, child.top),
      bottom: Math.max(span.bottom, child.bottom),
    }),
    own
  );
}

/** Where one line of a text box prints: its visual left, its top, its baseline, and the font box its glyphs fill. */
export interface LineGeometry {
  readonly left: number;
  readonly top: number;
  readonly baseline: number;
  readonly ink: Rect;
}

/**
 * A text box's line as the guide sets it: the tallest run's font box
 * centred on the line's rows, the line's width placed by the paragraph's
 * alignment. A font box taller than the line height reaches past its rows.
 */
export function lineGeometry(
  box: Laid,
  line: Line,
  index: number,
  measurer: Measurer,
  direction: Direction
): LineGeometry | null {
  const first = line.runs[0];
  if (box.element.kind !== 'text' || !first) return null;
  const { content } = box;
  const { lineHeight, textAlign = 'start' } = box.element;
  const size = Math.max(...line.runs.map((run) => run.font.sizePx));
  const { ascent, descent } = measurer.metrics(first.font);
  const top = content.y + index * lineHeight;
  const baseline = top + (lineHeight - (ascent + descent) * size) / 2 + ascent * size;
  const slack = content.width - line.width;
  const atEnd = (textAlign === 'start') === (direction === 'rtl');
  const left =
    textAlign === 'center' ? content.x + slack / 2 : atEnd ? content.x + slack : content.x;
  return {
    left,
    top,
    baseline,
    ink: {
      x: left,
      y: baseline - ascent * size,
      width: line.width,
      height: (ascent + descent) * size,
    },
  };
}

/** A rect's outline as four bands, each as deep as the stroke or the corner it rounds. */
const outlineRects = ({ x, y, width, height }: Rect, weight: number, radius = 0): Rect[] => {
  const depth = Math.min(Math.max(weight, radius), width / 2, height / 2);
  return [
    { x, y, width, height: depth },
    { x, y: y + height - depth, width, height: depth },
    { x, y, width: depth, height },
    { x: x + width - depth, y, width: depth, height },
  ];
};

/** The roles the guide draws over their whole box. */
const WHOLE: ReadonlySet<Meta['role']> = new Set<Meta['role']>([
  'fill',
  'country',
  'mark',
  'bar',
  'rule',
  'dot',
  'instrument',
  'plate',
  'picture',
]);

/** Roles whose box the guide draws with its subtree in it, never its children on their own. */
const CLOSED: ReadonlySet<Meta['role']> = new Set<Meta['role']>(['fill', 'country']);

/**
 * What a box inks on its own, its children aside, as the guide draws it
 * (./guide.ts `drawBox`): a whole-box role its rect, a frame its outline, a
 * choice its standing fill or edge and its lines, a text box its lines'
 * font boxes; a wash only paper.
 */
export function inkRects(box: Laid, measurer: Measurer, direction: Direction): Rect[] {
  const meta = metaOf(box.element);
  const { rect } = box;
  const lines = () =>
    (box.lines ?? []).flatMap((line, index) => {
      const geometry = lineGeometry(box, line, index, measurer, direction);
      return geometry ? [geometry.ink] : [];
    });
  if (!meta) return lines();
  if (meta.role === 'choice') {
    const row = standing(meta);
    if (row?.fill) return [rect];
    if (!row?.edge) return lines();
    const { weight, side } = row.edge;
    const edge =
      side === 'below'
        ? { x: rect.x, y: rect.y + rect.height - weight, width: rect.width, height: weight }
        : {
            x: direction === 'rtl' ? rect.x + rect.width - weight : rect.x,
            y: rect.y,
            width: weight,
            height: rect.height,
          };
    return [edge, ...lines()];
  }
  if (WHOLE.has(meta.role)) return [rect];
  if (meta.role === 'frame') return outlineRects(rect, meta.weight, meta.radius);
  if (meta.role === 'paper') return [];
  return lines();
}

/** Whether the guide draws a box's subtree inside it, never its children on their own: a fill, the country, a choice standing filled. */
export function closes(box: Laid): boolean {
  const meta = metaOf(box.element);
  return (
    (meta !== null && CLOSED.has(meta.role)) ||
    (meta?.role === 'choice' && standing(meta)?.fill !== undefined)
  );
}

/**
 * What a box lays over whatever the guide drew under it, its children
 * aside: a paper, an opaque frame (a card), a fill or a choice standing
 * filled their whole box; anything else its own ink, which lies over what
 * is under it as the site's later paint does.
 */
export function coverRects(box: Laid, measurer: Measurer, direction: Direction): Rect[] {
  return coversWhole(box) ? [box.rect] : inkRects(box, measurer, direction);
}

/** Whether a box lays its whole rect over what is under it: a paper (not a sheer one), an opaque frame, a fill, a choice standing filled. */
export function coversWhole(box: Laid): boolean {
  const meta = metaOf(box.element);
  return (
    (meta?.role === 'paper' && meta.sheer === undefined) ||
    meta?.role === 'fill' ||
    (meta?.role === 'frame' && meta.opaque === true) ||
    (meta?.role === 'choice' && standing(meta)?.fill !== undefined)
  );
}

/** Every rect a subtree inks, a veil below the floor inking nothing under it. */
export function subtreeInk(box: Laid, measurer: Measurer, direction: Direction): Rect[] {
  if (veiled(box)) return [];
  const own = inkRects(box, measurer, direction);
  return closes(box)
    ? own
    : [...own, ...box.children.flatMap((child) => subtreeInk(child, measurer, direction))];
}
