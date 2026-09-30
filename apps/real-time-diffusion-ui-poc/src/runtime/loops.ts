/**
 * The ambient loops read off a laid tree (docs/RTD_ANIMATION.md §4): each
 * element that declares one, its centre in its space, its section (or its
 * overlay root), the inks of the region it lies in, and its loop with the
 * timing function made an ease; none under a veil the guide does not print,
 * whose mark the model never paints. Pure.
 */

import {
  fadeOf,
  loopOf,
  metaOf,
  type FadeValue,
  type LoopSpec,
  type Timing,
  type Wash,
  type WashValue,
} from '../components';
import { cubicBezier, steps, type Ease } from '../engine/motion/easing';
import type { Loop } from '../engine/motion/loop';
import type { Element, Laid } from '../layout';
import { prints } from '../paint/contract';
import { sheerHides, sheerOver, sheersOf } from '../paint/sheer';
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
  /** The animated fades over it, whose values its weight takes each frame. */
  readonly pulses: readonly Pulse[];
  /** The sheer painted after it that it lies under, by index (0 none): its weight takes the share at each pixel. */
  readonly sheer: number;
}

/**
 * A fade the site animates for ever (the gauge's pulse): its id, whose
 * clock starts when it is first composed, and its loop; what lies under it
 * shows at its alpha times the rest of the opacities over it.
 */
export interface Pulse {
  readonly id: string;
  readonly loop: Loop<FadeValue>;
}

/** A CSS timing function as an ease. */
export const easeOfTiming = (timing: Timing): Ease =>
  'steps' in timing ? steps(timing.steps, timing.jump) : cubicBezier(timing);

/** Each declaration's loop, made once: the declarations are rebuilt on every compose, their loops are not. */
const made = new Map<string, Loop<string>>();
export const loopOfSpec = <K extends string>(spec: LoopSpec<K>): Loop<K> => {
  const key = JSON.stringify(spec);
  const known = made.get(key);
  if (known) return known;
  const built: Loop<K> = {
    ms: spec.ms,
    delayMs: spec.delayMs,
    ease: easeOfTiming(spec.timing),
    alternate: spec.alternate,
    base: spec.base,
    frames: spec.frames,
  };
  made.set(key, built);
  return built;
};

/** The animated fades over an element's contents: those over it, and its own where it pulses. */
export const pulsesUnder = (pulses: readonly Pulse[], element: Element): readonly Pulse[] => {
  const fade = fadeOf(element);
  return fade?.loop ? [...pulses, { id: fade.id, loop: loopOfSpec(fade.loop) }] : pulses;
};

/** Every loop declared under `laid`, in paint order; an overlay root's under its own id. */
export function loopsOf(laid: Laid, space: FrameSpace = 'document', overlay?: string): LoopBox[] {
  const loops: LoopBox[] = [];
  const sheers = sheersOf(laid);
  const visit = (
    box: Laid,
    surface: Surface,
    section: string | undefined,
    fill: ReturnType<typeof fillOf>,
    over: number,
    pulsing: readonly Pulse[]
  ) => {
    const meta = metaOf(box.element);
    if (meta?.role === 'veil' && !prints(meta.alpha)) return;
    // A mark a sheer leaves under the floor is not printed, and neither is its loop.
    if (sheerHides(sheers, box)) return;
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
    const pulses = pulsesUnder(pulsing, box.element);
    const wash = loopOf(box.element);
    const home = overlay ?? inSection;
    if (wash && home !== undefined) {
      loops.push({
        id: wash.id,
        section: home,
        space,
        centre: { x: box.rect.x + box.rect.width / 2, y: box.rect.y + box.rect.height / 2 },
        wash,
        loop: loopOfSpec(wash.loop),
        ground: groundOf(within, filled),
        opacity,
        pulses,
        sheer: space === 'document' ? (sheerOver(sheers, box)?.index ?? 0) : 0,
      });
    }
    for (const child of box.children) visit(child, within, inSection, filled, opacity, pulses);
  };
  visit(laid, 'paper', undefined, null, 1, []);
  return loops;
}
