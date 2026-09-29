/**
 * Choices and hit-testing (docs/REAL_TIME_DIFFUSION_UI.md §8): the pre-order
 * flatten of the box tree's choices in document model px, each with a hit
 * rect grown to the smallest target, searched in reverse paint order. Pure.
 */

import { metaOf, type StateSheet, type Target } from '../components';
import { contains, walk, type Laid, type Rect } from '../layout';
import type { FrameSpace } from './frames';

export interface Choice {
  readonly id: string;
  readonly target: Target;
  /** The space its rects are in: the document's, or the viewport's for an overlay root (§13.6). */
  readonly space: FrameSpace;
  /** The painted box: what lifts. */
  readonly rect: Rect;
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

/** Every choice in document order. */
export function choicesOf(
  laid: Laid,
  minSide: number,
  space: FrameSpace = 'document',
  overlay?: string
): Choice[] {
  const choices: Choice[] = [];
  for (const box of walk(laid)) {
    const meta = metaOf(box.element);
    if (meta?.role !== 'choice' || box.element.id === undefined) continue;
    choices.push({
      id: box.element.id,
      target: meta.target,
      space,
      rect: box.rect,
      hit: grown(box.rect, minSide),
      states: meta.states ?? null,
      ...(overlay !== undefined ? { overlay } : {}),
    });
  }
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
