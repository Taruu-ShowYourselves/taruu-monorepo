/**
 * The page in paint order as the loops read it (docs/RTD_ANIMATION.md §4):
 * every box the guide prints - none under a veil below the floor, none a
 * sheer hides, nothing under a box that closes - with what it lays over
 * what is under it and the opacities, the ink, the ground and the animated
 * fades over it. The fades and the stretches read the one walk. Pure.
 */

import { fadeOf, metaOf } from '../components';
import type { Laid, Rect } from '../layout';
import { closes, coverRects, coversWhole, veiled } from '../paint/inked';
import { sheerHides, sheersOf } from '../paint/sheer';
import type { Direction, Measurer } from '../text';
import type { Surface } from '../tokens';
import { fillOf, groundOf, type Ground } from './hit';
import { pulsesUnder, type Pulse } from './loops';

export interface Painted {
  readonly box: Laid;
  /** What it lays over what is under it: its whole rect where it covers, else its ink. Model px, in the document. */
  readonly rects: readonly Rect[];
  /** Whether it lays its whole rect: a paper, an opaque frame, a fill. */
  readonly whole: boolean;
  /** The product of the opacities over it and its own: each printed veil's share and each fade the site sets. */
  readonly alpha: number;
  /** The ink its glyphs take in place of the ground's, where an ink veil holds it; else none. */
  readonly ink: 'soft' | 'faint' | null;
  /** The inks of the region it lies in. */
  readonly ground: Ground;
  /** The animated fades over it and its own. */
  readonly pulses: readonly Pulse[];
}

/** Each laid tree's walk, made once: the fades and the stretches read the same one. */
const walked = new WeakMap<
  Laid,
  { measurer: Measurer; direction: Direction; painted: readonly Painted[] }
>();

/** Every box of `laid` the guide prints, in paint order. */
export function paintOrder(
  laid: Laid,
  measurer: Measurer,
  direction: Direction
): readonly Painted[] {
  const known = walked.get(laid);
  if (known?.measurer === measurer && known.direction === direction) return known.painted;
  const painted = walkOf(laid, measurer, direction);
  walked.set(laid, { measurer, direction, painted });
  return painted;
}

function walkOf(laid: Laid, measurer: Measurer, direction: Direction): Painted[] {
  const out: Painted[] = [];
  const sheers = sheersOf(laid);
  const visit = (
    box: Laid,
    surface: Surface,
    fill: ReturnType<typeof fillOf>,
    over: number,
    tint: Painted['ink'],
    pulsing: readonly Pulse[]
  ): void => {
    if (veiled(box) || sheerHides(sheers, box)) return;
    const meta = metaOf(box.element);
    const veil = meta?.role === 'veil' ? meta : null;
    const alpha =
      over * (veil && veil.ink === undefined ? veil.alpha : 1) * (fadeOf(box.element)?.alpha ?? 1);
    const ink = veil?.ink ?? tint;
    const within = meta?.role === 'section' ? meta.surface : surface;
    const pulses = pulsesUnder(pulsing, box.element);
    out.push({
      box,
      rects: coverRects(box, measurer, direction),
      whole: coversWhole(box),
      alpha,
      ink,
      ground: groundOf(within, fill),
      pulses,
    });
    if (closes(box)) return;
    const filled = fillOf(box) ?? fill;
    for (const child of box.children) visit(child, within, filled, alpha, ink, pulses);
  };
  visit(laid, 'paper', null, 1, null, []);
  return out;
}
