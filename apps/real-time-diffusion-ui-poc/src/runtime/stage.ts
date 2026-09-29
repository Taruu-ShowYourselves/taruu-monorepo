/**
 * The handoff's stage read off the laid tree (docs/RTD_ANIMATION.md §4): the
 * section that declares a handoff, what it declares, where the site layer
 * above it starts - the stage's bottom - and the bare strip about that
 * bottom, the paper no box prints on: the stage's last rows and the site
 * layer's first. The gap a lagging stage leaves reads the stage's frames
 * over that strip. Pure.
 */

import { handoffOf, metaOf, type Handoff } from '../components';
import type { Laid, Rect } from '../layout';
import { inkedSpan } from '../paint/inked';

export interface Stage {
  readonly id: string;
  readonly spec: Handoff;
  /** Document model px: the stage's top, and its bottom - the site layer's top. */
  readonly top: number;
  readonly siteTop: number;
  /** Model px above and below `siteTop` in which no box prints: bare paper. */
  readonly bare: { readonly above: number; readonly below: number };
}

/** The first section under `laid` that declares a handoff; null for none. */
export function stageOf(laid: Laid): Stage | null {
  const at = laid.children.findIndex(
    (box) =>
      handoffOf(box.element) !== null &&
      metaOf(box.element)?.role === 'section' &&
      box.element.id !== undefined
  );
  const box = laid.children[at];
  const spec = box && handoffOf(box.element);
  if (!box || !spec || box.element.id === undefined) return null;
  const top = box.rect.y;
  const siteTop = top + box.rect.height;
  const firstBelow = Math.min(
    laid.rect.y + laid.rect.height,
    ...laid.children.slice(at + 1).map((next) => inkedSpan(next).top)
  );
  return {
    id: box.element.id,
    spec,
    top,
    siteTop,
    bare: {
      above: Math.max(0, siteTop - Math.max(top, inkedSpan(box).bottom)),
      below: Math.max(0, firstBelow - siteTop),
    },
  };
}

/**
 * The stage as its frames hold it: the strip below its bottom no deeper than
 * the frames of its last row were painted past their clip.
 */
export function heldBy(
  stage: Stage,
  frames: readonly { readonly section: string; readonly rect: Rect }[]
): Stage {
  const painted = Math.max(
    stage.siteTop,
    ...frames.filter(({ section }) => section === stage.id).map(({ rect }) => rect.y + rect.height)
  );
  return {
    ...stage,
    bare: { ...stage.bare, below: Math.min(stage.bare.below, painted - stage.siteTop) },
  };
}
