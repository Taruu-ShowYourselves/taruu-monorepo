/** The box tree: pure data paint draws, hit-testing searches, tests assert on. */

import type { Line } from '../text';
import type { Element } from './element';

export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface Laid {
  readonly element: Element;
  /** Absolute, in the layout's px, border box. */
  readonly rect: Rect;
  /** The content box: where text sits. */
  readonly content: Rect;
  /** A text element's lines, at its content width. */
  readonly lines: readonly Line[] | null;
  readonly children: readonly Laid[];
}

export const contains = ({ x, y, width, height }: Rect, px: number, py: number): boolean =>
  px >= x && px <= x + width && py >= y && py <= y + height;

/** Every box in paint (pre-)order. */
export function* walk(laid: Laid): Generator<Laid> {
  yield laid;
  for (const child of laid.children) yield* walk(child);
}

/** The box with an id, or null. */
export const find = (laid: Laid, id: string): Laid | null => {
  for (const box of walk(laid)) if (box.element.id === id) return box;
  return null;
};
