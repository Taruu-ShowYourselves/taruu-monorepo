/**
 * The element tree the layout lays out (docs/REAL_TIME_DIFFUSION_UI.md §6,
 * §8): frozen records, a CSS-subset style per element, text as a leaf of
 * styled runs. Units are the layout's px (the tokens at `zoom`); `%` and
 * `auto` as in CSS.
 */

import type { Run } from '../text';

export type Length = number | `${number}%` | 'auto';
export type Bound = number | `${number}%`;

/** Per-edge values; `start`/`end` follow the direction, `all` sets every edge. */
export interface Edges {
  readonly top?: number;
  readonly right?: number;
  readonly bottom?: number;
  readonly left?: number;
  readonly start?: number;
  readonly end?: number;
  readonly horizontal?: number;
  readonly vertical?: number;
  readonly all?: number;
}

export type Justify = 'start' | 'center' | 'end' | 'between' | 'around' | 'evenly';
export type Align = 'auto' | 'start' | 'center' | 'end' | 'stretch' | 'baseline';

export interface Style {
  readonly flow?: 'row' | 'column';
  readonly wrap?: boolean;
  readonly justify?: Justify;
  readonly align?: Align;
  readonly alignSelf?: Align;
  readonly gap?: number | { readonly row?: number; readonly column?: number };
  readonly padding?: number | Edges;
  readonly margin?: number | Edges;
  readonly width?: Length;
  readonly height?: Length;
  readonly minWidth?: Bound;
  readonly maxWidth?: Bound;
  readonly minHeight?: Bound;
  readonly maxHeight?: Bound;
  readonly grow?: number;
  readonly shrink?: number;
  readonly basis?: Length;
  readonly position?: 'relative' | 'absolute';
  readonly inset?: Edges;
  /**
   * CSS `transform: scale(by)` about `transform-origin`, for a box whose
   * contents the composer already draws at `by`: its insets place the box
   * at `1 / by` of its size, which then scales about `origin` - shares of
   * the box, physical, as the origin's percentages. The box and all it holds
   * move together; the flow around it is untouched, as a transform leaves it.
   */
  readonly scaled?: {
    readonly by: number;
    readonly origin: { readonly x: number; readonly y: number };
  };
}

interface Common {
  /** A stable name: what a choice keeps across layouts, what tests find. */
  readonly id?: string;
  readonly style: Style;
  /** What the element means to paint and to input; the components layer types it. */
  readonly meta?: unknown;
  /** How it moves (docs/RTD_ANIMATION.md): nothing it paints, so no key reads it; the components layer types it. */
  readonly motion?: unknown;
}

export interface BoxElement extends Common {
  readonly kind: 'box';
  readonly children: readonly Element[];
}

export interface TextElement extends Common {
  readonly kind: 'text';
  readonly runs: readonly Run[];
  /** Line pitch, px. */
  readonly lineHeight: number;
  readonly textAlign?: 'start' | 'center' | 'end';
  /** A clamp: at most this many lines. */
  readonly lines?: number;
  /** Headline balance: the last line at least this share of the first. */
  readonly balance?: number;
}

export type Element = BoxElement | TextElement;
