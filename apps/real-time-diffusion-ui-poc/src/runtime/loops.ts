/**
 * The ambient loops read off a laid tree (docs/RTD_ANIMATION.md §4): each
 * element that declares one, its centre in its space, its section (or its
 * overlay root), the inks of the region it lies in, and its loop with the
 * timing function made an ease; none under a veil the guide does not print,
 * whose mark the model never paints. Pure.
 */

import { fadeOf, loopOf, metaOf, type Timing, type Wash, type WashValue } from '../components';
import { cubicBezier, steps, type Ease } from '../engine/motion/easing';
import type { Loop } from '../engine/motion/loop';
import type { Laid } from '../layout';
import { prints } from '../paint/contract';
import type { Surface } from '../tokens';
import type { FrameSpace } from './frames';
import { fillOf, groundOf, type Ground } from './hit';

export interface LoopBox {
  readonly id: string;
  /** Its section, or the overlay root it stands in. */
  readonly section: string;
  readonly space: FrameSpace;
  /** The element's centre, model px in its space. */
  readonly centre: { readonly x: number; readonly y: number };
  readonly wash: Wash;
  readonly loop: Loop<WashValue>;
  readonly ground: Ground;
  /** The opacities over it: each printed veil's share and each fade its ancestors declare. */
  readonly opacity: number;
}

/** A CSS timing function as an ease. */
export const easeOfTiming = (timing: Timing): Ease =>
  'steps' in timing ? steps(timing.steps, timing.jump) : cubicBezier(timing);

/** Each declaration's loop, made once: the declarations are rebuilt on every compose, their loops are not. */
const made = new Map<string, Loop<WashValue>>();
const loopOfWash = ({ loop }: Wash): Loop<WashValue> => {
  const key = JSON.stringify(loop);
  const known = made.get(key);
  if (known) return known;
  const built: Loop<WashValue> = {
    ms: loop.ms,
    delayMs: loop.delayMs,
    ease: easeOfTiming(loop.timing),
    alternate: loop.alternate,
    base: loop.base,
    frames: loop.frames,
  };
  made.set(key, built);
  return built;
};

/** Every loop declared under `laid`, in paint order; an overlay root's under its own id. */
export function loopsOf(laid: Laid, space: FrameSpace = 'document', overlay?: string): LoopBox[] {
  const loops: LoopBox[] = [];
  const visit = (
    box: Laid,
    surface: Surface,
    section: string | undefined,
    fill: ReturnType<typeof fillOf>,
    over: number
  ) => {
    const meta = metaOf(box.element);
    if (meta?.role === 'veil' && !prints(meta.alpha)) return;
    // A printed veil prints in full ink, so its share, like a fade's, is the
    // layer's to lend; an ink veil is a colour, and lays no opacity on a wash.
    const opacity =
      over *
      (meta?.role === 'veil' && meta.ink === undefined ? meta.alpha : 1) *
      (fadeOf(box.element)?.alpha ?? 1);
    const isSection = meta?.role === 'section';
    const within = isSection ? meta.surface : surface;
    const inSection = isSection ? box.element.id : section;
    const filled = fillOf(box) ?? fill;
    const wash = loopOf(box.element);
    const home = overlay ?? inSection;
    if (wash && home !== undefined) {
      loops.push({
        id: wash.id,
        section: home,
        space,
        centre: { x: box.rect.x + box.rect.width / 2, y: box.rect.y + box.rect.height / 2 },
        wash,
        loop: loopOfWash(wash),
        ground: groundOf(within, filled),
        opacity,
      });
    }
    for (const child of box.children) visit(child, within, inSection, filled, opacity);
  };
  visit(laid, 'paper', undefined, null, 1);
  return loops;
}
