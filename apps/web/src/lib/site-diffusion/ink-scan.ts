/**
 * The ink map's tree walk (docs/SITE_DIFFUSION.md, Separation): which nodes
 * set the drum under their box, and which are photographs. Pure over an
 * adapter, so the rule is tested without a DOM; the DOM adapter lives with
 * the component.
 */

import { drumOf, toHex, type PrintPalette } from './palette';

/** What the walk reads of a node - the computed style it needs, and its shape. */
export interface InkNode<N> {
  children(node: N): readonly N[];
  /** Hidden nodes and their subtrees are not read. */
  hidden(node: N): boolean;
  photographic(node: N): boolean;
  /** Fixed, absolute or sticky: it floats over whatever is under it. */
  lifted(node: N): boolean;
  /** Fixed or sticky: pinned to the viewport, it does not scroll with the page. */
  anchored(node: N): boolean;
  background(node: N): string;
  /** The colour of the node's own marks: its own text, or an SVG shape's fill/stroke. */
  marks(node: N): readonly string[];
}

export type InkCandidate<N> =
  | { readonly node: N; readonly kind: 'drum'; readonly drum: number }
  | { readonly node: N; readonly kind: 'image' };

/**
 * Every node whose box sets the drum under it, in paint (document) order,
 * plus every photograph.
 *
 * - An opaque background sets its box's drum - its spot, or black ink - when
 *   that differs from the drum around it, or when it floats over the page (a
 *   dialog panel over a red section resets to black).
 * - Own marks in a spot colour set their box to that spot. Dark type inside
 *   a spot box is left to the service, which prints what is closer to black
 *   than to the spot as black.
 */
export function scanInk<N>(root: N, adapter: InkNode<N>, palette: PrintPalette): InkCandidate<N>[] {
  return scanPage(root, adapter, palette).ink;
}

export interface PageScan<N> {
  readonly ink: InkCandidate<N>[];
  /**
   * The outermost anchored surfaces (docs/SITE_DIFFUSION.md, Motion): each
   * moves as one piece while the page scrolls - what is inside moves with it.
   */
  readonly anchors: N[];
}

/** One walk for both: the ink map's candidates and the anchored surfaces. */
export function scanPage<N>(root: N, adapter: InkNode<N>, palette: PrintPalette): PageScan<N> {
  const found: InkCandidate<N>[] = [];
  const anchors: N[] = [];

  const walk = (node: N, around: number, inAnchor: boolean): void => {
    if (adapter.hidden(node)) return;
    const anchored = !inAnchor && adapter.anchored(node);
    if (anchored) anchors.push(node);
    if (adapter.photographic(node)) found.push({ node, kind: 'image' });

    let drum = around;
    const background = adapter.background(node);
    const spot = drumOf(background, palette);
    const set = spot ?? (toHex(background) !== null ? 0 : null);
    if (set !== null && (set !== drum || adapter.lifted(node))) {
      found.push({ node, kind: 'drum', drum: set });
      drum = set;
    }

    const mark = adapter
      .marks(node)
      .map((colour) => drumOf(colour, palette))
      .find((found): found is number => found !== null);
    if (mark !== undefined && mark !== drum) {
      found.push({ node, kind: 'drum', drum: mark });
      drum = mark;
    }

    for (const child of adapter.children(node)) walk(child, drum, inAnchor || anchored);
  };

  walk(root, 0, false);
  return { ink: found, anchors };
}
