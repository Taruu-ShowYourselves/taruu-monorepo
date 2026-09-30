/**
 * Choices and hit-testing (docs/REAL_TIME_DIFFUSION_UI.md §8): the pre-order
 * flatten of the box tree's choices in document model px, each with a hit
 * rect grown to the smallest target, searched in reverse paint order. Pure.
 */

import type { PressColor } from '@sync/design-tokens';
import { metaOf, type Press, type StateInk, type StateSheet, type Target } from '../components';
import { contains, walk, type Laid, type Rect } from '../layout';
import { glyphInk, INKS, inkPaper, PAPERS, type Surface } from '../tokens';
import type { FrameSpace } from './frames';

/**
 * The colours a choice is painted in at rest (docs/RTD_ANIMATION.md §4):
 * its paper and its ink - the surface's paper and the label's ink, or a
 * fill's ink and its knockout's paper - the accent its marks print in (the
 * red, or the ink where the red is its paper or its ink), and the paper a
 * knockout's glyphs print as on its surface.
 */
export interface Painting {
  readonly back: PressColor;
  readonly fore: PressColor;
  readonly accent: PressColor;
  readonly knockout: PressColor;
}

export interface Choice {
  readonly id: string;
  readonly target: Target;
  /** The space its rects are in: the document's, or the viewport's for an overlay root (§13.6). */
  readonly space: FrameSpace;
  /** The painted box: what a state's fill covers. */
  readonly rect: Rect;
  /** What moves when it is posed: its box, or the frame or fill holding only it (an answer's cell). */
  readonly body: Rect;
  readonly painting: Painting;
  /** Its press, where its component declares one. */
  readonly press: Press | null;
  /** What a press lands on: the box grown to at least `minSide` each way, centred. */
  readonly hit: Rect;
  /** Its state sheet, where its component declares one (docs/RTD_ENGINES.md §2). */
  readonly states: StateSheet | null;
  /** The overlay root it belongs to (§13.6); none for the document's. */
  readonly overlay?: string;
}

const grown = (rect: Rect, minSide: number): Rect => {
  const width = Math.max(rect.width, minSide);
  const height = Math.max(rect.height, minSide);
  return {
    x: rect.x - (width - rect.width) / 2,
    y: rect.y - (height - rect.height) / 2,
    width,
    height,
  };
};

/** The fill a box is, if any. */
export const fillOf = (box: Laid | undefined): StateInk | null => {
  const meta = box ? metaOf(box.element) : undefined;
  return meta?.role === 'fill' ? meta.ink : null;
};

/** Whether a box is a frame or a fill: a body a choice alone can stand in. */
const holds = (box: Laid | undefined): boolean => {
  const role = box ? metaOf(box.element)?.role : undefined;
  return role === 'frame' || role === 'fill';
};

/** The label's ink: the red where every run prints red, the glyph ink otherwise. */
const labelInk = (choice: Laid, surface: Surface): PressColor => {
  for (const box of walk(choice)) {
    if (box.element.kind !== 'text') continue;
    const red = box.element.runs.every(({ key }) => key === 'red' || key === 'stress');
    return red ? INKS.red : glyphInk(surface);
  }
  return glyphInk(surface);
};

const accentOf = (back: PressColor, fore: PressColor): PressColor =>
  back === INKS.red || fore === INKS.red ? INKS.ink : INKS.red;

/** A knockout's glyphs print the site's paper: bare, or the paper where the surface's glyph ink is it. */
const knockoutOf = (surface: Surface): PressColor =>
  inkPaper(surface) ? PAPERS.paper : PAPERS[surface];

/** The three inks a region prints in: its fill or its surface's paper, what its glyphs print, and the third. */
export interface Ground {
  readonly back: PressColor;
  readonly fore: PressColor;
  readonly accent: PressColor;
}

/** A region's inks within `surface` under `fill`: what a loop over it maps (docs/RTD_ANIMATION.md §4). */
export const groundOf = (surface: Surface, fill: StateInk | null): Ground => {
  const back = fill === null ? PAPERS[surface] : INKS[fill];
  const fore = fill === null ? glyphInk(surface) : knockoutOf(surface);
  return { back, fore, accent: accentOf(back, fore) };
};

const paintingOf = (choice: Laid, surface: Surface, fill: StateInk | null): Painting => {
  const { back } = groundOf(surface, fill);
  const fore = fill === null ? labelInk(choice, surface) : knockoutOf(surface);
  return { back, fore, accent: accentOf(back, fore), knockout: knockoutOf(surface) };
};

/** Every choice in document order. */
export function choicesOf(
  laid: Laid,
  minSide: number,
  space: FrameSpace = 'document',
  overlay?: string
): Choice[] {
  const choices: Choice[] = [];
  const visit = (box: Laid, parent: Laid | undefined, surface: Surface, fill: StateInk | null) => {
    const meta = metaOf(box.element);
    const within = meta?.role === 'section' ? meta.surface : surface;
    const filled = fillOf(box) ?? fill;
    if (meta?.role === 'choice' && box.element.id !== undefined) {
      const only = box.children.length === 1 ? box.children[0] : undefined;
      const body = parent?.children.length === 1 && holds(parent) ? parent.rect : box.rect;
      choices.push({
        id: box.element.id,
        target: meta.target,
        space,
        rect: box.rect,
        hit: grown(box.rect, minSide),
        body,
        painting: paintingOf(box, within, fillOf(only) ?? filled),
        states: meta.states ?? null,
        press: meta.press ?? null,
        ...(overlay !== undefined ? { overlay } : {}),
      });
    }
    for (const child of box.children) visit(child, box, within, filled);
  };
  visit(laid, undefined, 'paper', null);
  return choices;
}

/** The topmost choice under a document point, or null. */
export const choiceAt = (choices: readonly Choice[], x: number, y: number): Choice | null =>
  [...choices].reverse().find(({ hit }) => contains(hit, x, y)) ?? null;

/** The choice after (or before) the current one in document order, wrapping; null with none. */
export function nextChoice(
  choices: readonly Choice[],
  current: string | null,
  by: 1 | -1
): Choice | null {
  if (choices.length === 0) return null;
  const at = current === null ? -1 : choices.findIndex(({ id }) => id === current);
  const from = at < 0 ? (by > 0 ? -1 : choices.length) : at;
  return choices[(from + by + choices.length) % choices.length] ?? null;
}
