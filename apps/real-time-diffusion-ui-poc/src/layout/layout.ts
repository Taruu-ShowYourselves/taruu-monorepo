/**
 * Element tree -> box tree through Yoga (docs/REAL_TIME_DIFFUSION_UI.md §6).
 * The engine is injected (`loadYoga()` once, by the caller); a Yoga tree is
 * built per layout and freed in `finally`; measure functions never throw into
 * the wasm. Text measures through `../text` at the width Yoga offers and is
 * read back at the width Yoga settles on.
 */

import {
  Align as YAlign,
  Direction as YDirection,
  Edge,
  FlexDirection,
  Gutter,
  Justify as YJustify,
  MeasureMode,
  PositionType,
  Wrap,
  type MeasureFunction,
  type Node,
  type Yoga,
} from 'yoga-layout/load';
import { layoutParagraph, paragraphWidth, type Direction, type Line, type Measurer } from '../text';
import type { Laid, Rect } from './box';
import type { Align, Edges, Element, Justify, Style, TextElement } from './element';

export interface Viewport {
  readonly width: number;
  /** Unset: the document is as tall as its content. */
  readonly height?: number;
  readonly direction: Direction;
}

const JUSTIFY: Record<Justify, YJustify> = {
  start: YJustify.FlexStart,
  center: YJustify.Center,
  end: YJustify.FlexEnd,
  between: YJustify.SpaceBetween,
  around: YJustify.SpaceAround,
  evenly: YJustify.SpaceEvenly,
};

const ALIGN: Record<Align, YAlign> = {
  auto: YAlign.Auto,
  start: YAlign.FlexStart,
  center: YAlign.Center,
  end: YAlign.FlexEnd,
  stretch: YAlign.Stretch,
  baseline: YAlign.Baseline,
};

const EDGES: readonly (readonly [keyof Edges, Edge])[] = [
  ['all', Edge.All],
  ['horizontal', Edge.Horizontal],
  ['vertical', Edge.Vertical],
  ['start', Edge.Start],
  ['end', Edge.End],
  ['top', Edge.Top],
  ['right', Edge.Right],
  ['bottom', Edge.Bottom],
  ['left', Edge.Left],
];

const eachEdge = (
  value: number | Edges | undefined,
  set: (edge: Edge, px: number) => void
): void => {
  if (value === undefined) return;
  if (typeof value === 'number') {
    set(Edge.All, value);
    return;
  }
  for (const [key, edge] of EDGES) {
    const px = value[key];
    if (px !== undefined) set(edge, px);
  }
};

function applyStyle(node: Node, style: Style): void {
  if (style.flow !== undefined)
    node.setFlexDirection(style.flow === 'row' ? FlexDirection.Row : FlexDirection.Column);
  if (style.wrap !== undefined) node.setFlexWrap(style.wrap ? Wrap.Wrap : Wrap.NoWrap);
  if (style.justify !== undefined) node.setJustifyContent(JUSTIFY[style.justify]);
  if (style.align !== undefined) node.setAlignItems(ALIGN[style.align]);
  if (style.alignSelf !== undefined) node.setAlignSelf(ALIGN[style.alignSelf]);
  if (style.gap !== undefined) {
    if (typeof style.gap === 'number') node.setGap(Gutter.All, style.gap);
    else {
      if (style.gap.row !== undefined) node.setGap(Gutter.Row, style.gap.row);
      if (style.gap.column !== undefined) node.setGap(Gutter.Column, style.gap.column);
    }
  }
  eachEdge(style.padding, (edge, px) => {
    node.setPadding(edge, px);
  });
  eachEdge(style.margin, (edge, px) => {
    node.setMargin(edge, px);
  });
  eachEdge(style.inset, (edge, px) => {
    node.setPosition(edge, px);
  });
  if (style.width !== undefined) node.setWidth(style.width);
  if (style.height !== undefined) node.setHeight(style.height);
  if (style.minWidth !== undefined) node.setMinWidth(style.minWidth);
  if (style.maxWidth !== undefined) node.setMaxWidth(style.maxWidth);
  if (style.minHeight !== undefined) node.setMinHeight(style.minHeight);
  if (style.maxHeight !== undefined) node.setMaxHeight(style.maxHeight);
  if (style.grow !== undefined) node.setFlexGrow(style.grow);
  if (style.shrink !== undefined) node.setFlexShrink(style.shrink);
  if (style.basis !== undefined) node.setFlexBasis(style.basis);
  if (style.position !== undefined) {
    node.setPositionType(
      style.position === 'absolute' ? PositionType.Absolute : PositionType.Relative
    );
  }
}

/** A text element's lines at a measure, remembered per layout. */
class TextCache {
  private readonly lines = new Map<TextElement, Map<number, readonly Line[]>>();

  constructor(
    private readonly measurer: Measurer,
    private readonly direction: Direction
  ) {}

  at(element: TextElement, maxWidth: number): readonly Line[] {
    let byWidth = this.lines.get(element);
    if (!byWidth) {
      byWidth = new Map();
      this.lines.set(element, byWidth);
    }
    const hit = byWidth.get(maxWidth);
    if (hit) return hit;
    const options = {
      direction: this.direction,
      maxWidth,
      ...(element.lines !== undefined ? { lines: element.lines } : {}),
      ...(element.balance !== undefined ? { balance: element.balance } : {}),
    };
    const lines = layoutParagraph(element.runs, options, this.measurer);
    byWidth.set(maxWidth, lines);
    return lines;
  }
}

const measureText =
  (element: TextElement, cache: TextCache): MeasureFunction =>
  (width, widthMode) => {
    try {
      const maxWidth = widthMode === MeasureMode.Undefined ? Infinity : width;
      const lines = cache.at(element, maxWidth);
      const wanted = paragraphWidth(lines);
      return {
        width: widthMode === MeasureMode.Exactly ? width : Math.min(maxWidth, Math.ceil(wanted)),
        height: lines.length * element.lineHeight,
      };
    } catch {
      // A measure that throws would unwind through the wasm; an empty box is the safe answer.
      return { width: 0, height: 0 };
    }
  };

function build(yoga: Yoga, element: Element, cache: TextCache): Node {
  const node = yoga.Node.create();
  applyStyle(node, element.style);
  if (element.kind === 'text') {
    node.setMeasureFunc(measureText(element, cache));
  } else {
    element.children.forEach((child, index) => {
      node.insertChild(build(yoga, child, cache), index);
    });
  }
  return node;
}

/**
 * Whether a box's insets hold it by its far edge on an axis (right, bottom):
 * set there and not at the near edge. `start` and `end` resolve by direction.
 */
const heldFar = (inset: Edges | undefined, direction: Direction) => {
  const rtl = direction === 'rtl';
  const set = (...keys: (keyof Edges)[]) => keys.some((key) => inset?.[key] !== undefined);
  return {
    x:
      set(rtl ? 'start' : 'end', 'right') &&
      !set(rtl ? 'end' : 'start', 'left', 'horizontal', 'all'),
    y: set('bottom') && !set('top', 'vertical', 'all'),
  };
};

/**
 * How far a scaled box moves from where its insets put it at its drawn size
 * (`Style.scaled`): the unscaled box `size / by` is placed by the same
 * insets, then scaled about the origin's share of it.
 */
const scaledShift = (size: number, by: number, origin: number, far: boolean) =>
  (size - size / by) * ((far ? 1 : 0) - origin);

function read(
  node: Node,
  element: Element,
  cache: TextCache,
  originX: number,
  originY: number,
  direction: Direction
): Laid {
  const width = node.getComputedWidth();
  const height = node.getComputedHeight();
  const { scaled } = element.style;
  const far = scaled ? heldFar(element.style.inset, direction) : null;
  const rect: Rect = {
    x:
      originX +
      node.getComputedLeft() +
      (scaled && far ? scaledShift(width, scaled.by, scaled.origin.x, far.x) : 0),
    y:
      originY +
      node.getComputedTop() +
      (scaled && far ? scaledShift(height, scaled.by, scaled.origin.y, far.y) : 0),
    width,
    height,
  };
  const content: Rect = {
    x: rect.x + node.getComputedPadding(Edge.Left) + node.getComputedBorder(Edge.Left),
    y: rect.y + node.getComputedPadding(Edge.Top) + node.getComputedBorder(Edge.Top),
    width:
      rect.width -
      node.getComputedPadding(Edge.Left) -
      node.getComputedPadding(Edge.Right) -
      node.getComputedBorder(Edge.Left) -
      node.getComputedBorder(Edge.Right),
    height:
      rect.height -
      node.getComputedPadding(Edge.Top) -
      node.getComputedPadding(Edge.Bottom) -
      node.getComputedBorder(Edge.Top) -
      node.getComputedBorder(Edge.Bottom),
  };
  if (element.kind === 'text') {
    return { element, rect, content, lines: cache.at(element, content.width), children: [] };
  }
  const children = element.children.map((child, index) =>
    read(node.getChild(index), child, cache, rect.x, rect.y, direction)
  );
  return { element, rect, content, lines: null, children };
}

/** The box tree of an element tree at a viewport. */
export function layout(root: Element, viewport: Viewport, yoga: Yoga, measurer: Measurer): Laid {
  const cache = new TextCache(measurer, viewport.direction);
  const node = build(yoga, root, cache);
  try {
    node.calculateLayout(
      viewport.width,
      viewport.height ?? 'auto',
      viewport.direction === 'rtl' ? YDirection.RTL : YDirection.LTR
    );
    return read(node, root, cache, 0, 0, viewport.direction);
  } finally {
    node.freeRecursive();
  }
}
