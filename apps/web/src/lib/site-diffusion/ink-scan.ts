/**
 * The ink map's tree walk (docs/SITE_DIFFUSION.md, Separation): which nodes
 * set the drum under their box, and which are photographs; for a blend
 * (§3a, phase D), which are the DOM's own marks, and what every box moves
 * with. Pure over an adapter, so the rule is tested without a DOM; the DOM
 * adapter lives with the component.
 */

import { WINDOW_CARRIER, type Carrier } from './motion';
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
  /** Fixed: no ancestor's scrollport clips it. */
  fixed(node: N): boolean;
  background(node: N): string;
  /** The colour of the node's own marks: its own text, or an SVG shape's fill/stroke. */
  marks(node: N): readonly string[];
  /** Clips what it holds to its scrollport (overflow other than visible): it may scroll. */
  clips(node: N): boolean;
  /** Holds non-blank text of its own. */
  text(node: N): boolean;
  /** A control a reader operates: native, an ARIA widget role, or editable. */
  control(node: N): boolean;
  /**
   * Paints nothing, and nothing inside it can: transparent, or clipped to no
   * area (`clippedAway`). Its subtree is not read.
   */
  unseen(node: N): boolean;
}

/** One CSS length of a clip: px, or % of `whole`; null for anything else (calc(), em...). */
function lengthOf(value: string, whole: number): number | null {
  const match = /^(-?[\d.]+)(px|%)?$/.exec(value);
  if (!match) return null;
  const amount = Number(match[1]);
  if (match[2] === '%') return (amount / 100) * whole;
  return match[2] === 'px' || amount === 0 ? amount : null;
}

/**
 * Whether a computed `clip-path` or `clip` leaves no area of a `size` border
 * box: the visually-hidden idioms (`inset(50%)`, `rect(0 0 0 0)`) and a
 * collapsed reveal (`inset(0 0 100% 0)`). Any other shape is taken as
 * showing - a mark over nothing keeps the page's pixels there, while text
 * that shows and is not marked may print illegibly. `clip` applies only to
 * an absolutely positioned box (`clipApplies`).
 */
export function clippedAway(
  clipPath: string,
  clip: string,
  size: { readonly width: number; readonly height: number },
  clipApplies: boolean
): boolean {
  const inset = /^inset\(([^)]*)\)$/.exec(clipPath.trim());
  if (inset) {
    const values = inset[1].split(/\s+round\s+/)[0].trim().split(/\s+/);
    const [top, right = top, bottom = top, left = right] = values;
    const edges = [
      lengthOf(top, size.height),
      lengthOf(right, size.width),
      lengthOf(bottom, size.height),
      lengthOf(left, size.width),
    ];
    if (edges.every((edge): edge is number => edge !== null)) {
      const [t, r, b, l] = edges;
      if (t + b >= size.height || l + r >= size.width) return true;
    }
  }
  const rect = clipApplies ? /^rect\(([^)]*)\)$/.exec(clip.trim()) : null;
  if (!rect) return false;
  const [top, right, bottom, left] = rect[1].split(/[\s,]+/).filter(Boolean);
  const edge = (value: string | undefined, auto: number) =>
    value === undefined || value === 'auto' ? auto : lengthOf(value, 0);
  const t = edge(top, 0);
  const r = edge(right, size.width);
  const b = edge(bottom, size.height);
  const l = edge(left, 0);
  return t !== null && r !== null && b !== null && l !== null && (b <= t || r <= l);
}

/** What a box moves with (`motion.ts`): its carrier. */
interface Carried<N> {
  readonly carrier: Carrier<N>;
}

export type InkCandidate<N> = Carried<N> &
  (
    | { readonly node: N; readonly kind: 'drum'; readonly drum: number }
    | { readonly node: N; readonly kind: 'image' }
  );

/**
 * The DOM's own marks (phase D), in paint order: a node's text lines, a
 * control's box, or an opaque surface's box that covers what was painted
 * before it. Text is carried by the node's inside (its own scroll and clip
 * apply); boxes by its outside.
 */
export interface MarkCandidate<N> extends Carried<N> {
  readonly node: N;
  readonly kind: 'text' | 'control' | 'occluder';
}

/** A clipping element: its scrollport clips, and its scroll moves, what it holds. */
export interface ScrollerCandidate<N> extends Carried<N> {
  readonly node: N;
  /** Carries the scrollport itself: the element's outside. */
  readonly outside: Carrier<N>;
  /** The anchored surface it rides in (an index into `anchors`); null: the flow. */
  readonly anchor: number | null;
}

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
  /** The DOM's marks: the flow's first, then each anchored surface's, in document order. */
  readonly marks: MarkCandidate<N>[];
  /** Every clipping element, in document order. */
  readonly scrollers: ScrollerCandidate<N>[];
}

/** One walk for all: the ink map's candidates, the anchored surfaces, the marks and the scrollers. */
export function scanPage<N>(root: N, adapter: InkNode<N>, palette: PrintPalette): PageScan<N> {
  const found: InkCandidate<N>[] = [];
  const anchors: N[] = [];
  // Paint order: the flow's marks, then each anchored surface's.
  const layers: MarkCandidate<N>[][] = [[]];
  const scrollers: ScrollerCandidate<N>[] = [];

  interface Around {
    readonly drum: number;
    readonly carrier: Carrier<N>;
    /** The anchored surface it is in: an index into `anchors`, or -1. */
    readonly anchor: number;
  }

  const walk = (node: N, around: Around): void => {
    if (adapter.hidden(node) || adapter.unseen(node)) return;
    const anchored = around.anchor < 0 && adapter.anchored(node);
    const anchor = anchored ? anchors.push(node) - 1 : around.anchor;
    if (anchored) layers.push([]);
    const outside: Carrier<N> = anchored
      ? {
          parent: around.carrier,
          node,
          kind: 'anchor',
          escapes: adapter.fixed(node),
        }
      : around.carrier;
    const clips = adapter.clips(node);
    const inside: Carrier<N> = clips
      ? { parent: outside, node, kind: 'scroll', escapes: false }
      : outside;
    if (clips) {
      scrollers.push({
        node,
        carrier: inside,
        outside,
        anchor: anchor < 0 ? null : anchor,
      });
    }
    if (adapter.photographic(node)) found.push({ node, kind: 'image', carrier: outside });

    let drum = around.drum;
    const background = adapter.background(node);
    const spot = drumOf(background, palette);
    const opaque = toHex(background) !== null;
    const set = spot ?? (opaque ? 0 : null);
    if (set !== null && (set !== drum || adapter.lifted(node))) {
      found.push({ node, kind: 'drum', drum: set, carrier: outside });
      drum = set;
    }

    const mark = adapter
      .marks(node)
      .map((colour) => drumOf(colour, palette))
      .find((found): found is number => found !== null);
    if (mark !== undefined && mark !== drum) {
      found.push({ node, kind: 'drum', drum: mark, carrier: outside });
      drum = mark;
    }

    const layer = layers[anchor + 1];
    if (anchor >= 0 && opaque) layer.push({ node, kind: 'occluder', carrier: outside });
    if (adapter.control(node)) layer.push({ node, kind: 'control', carrier: outside });
    if (adapter.text(node)) layer.push({ node, kind: 'text', carrier: inside });

    for (const child of adapter.children(node)) {
      walk(child, { drum, carrier: inside, anchor });
    }
  };

  walk(root, { drum: 0, carrier: WINDOW_CARRIER, anchor: -1 });
  return { ink: found, anchors, marks: layers.flat(), scrollers };
}
