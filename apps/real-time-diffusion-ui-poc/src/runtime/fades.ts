/**
 * The fades' regions (docs/RTD_ANIMATION.md §4): what of the page shows at
 * less than full ink that the guide prints in full - a veil at or above the
 * floor prints its subtree whole, and a fade the site sets (the ledger
 * field's 0.62) is not printed at all - so the presenter lends each its
 * share back; an ink veil (the soft and faint inks) prints its glyphs in
 * the full ink, and the presenter gives them theirs. In paint order: each
 * rect a faded box lays down, padded by `pad` (what the model may bleed
 * past its sketch), at the product of the opacities over it, in the ink
 * over it, in its ground; then each later rect that covers one of them -
 * ink, a paper, an opaque frame, a fill - as it is. A fade the site
 * animates (the gauge's pulse) makes its region's α move and nothing else:
 * the region is drawn once, and its entry takes the fade's loop value each
 * frame. A sheer paper (the claim's wash) is a fade of all painted before
 * it: every rect walked before it that it meets is listed again after it,
 * in order, marked with its index, and the presenter evaluates its share
 * per pixel; what paints after it covers them as before. Pure: the
 * presenter draws the list into its map.
 */

import type { PressColor } from '@sync/design-tokens';
import { shimmers, type LedgerMarkKind } from '@sync/civic/press/ledger-marks';
import { fadeOf, metaOf } from '../components';
import type { Rgb } from '../engine/motion/mix';
import { IDENTITY, paletteMap, type Affine } from '../engine/motion/palette';
import type { Laid, Rect } from '../layout';
import { closes, coverRects, coversWhole, veiled } from '../paint/inked';
import { glyphOpacity } from '../paint/instruments';
import { sheerHides, sheersOf, type SheerAt } from '../paint/sheer';
import type { Direction, Measurer } from '../text';
import { INKS, type Surface } from '../tokens';
import type { FadeCell } from './fade-map';
import { labelGlyph } from './labels';
import { fillOf, groundOf, type Ground } from './hit';
import { pulsesUnder, type Pulse } from './loops';
import type { ShownFades } from './present';

export interface FadeRect {
  /** Model px, in the document. */
  readonly rect: Rect;
  /** The share of it that shows over its paper; 1 where a later rect covers the fades under it. */
  readonly alpha: number;
  /** The inks of the region it lies in: the paper it fades toward among them. */
  readonly ground: Ground;
  /** The ink its glyphs take in place of the ground's, where an ink veil holds it; else none. */
  readonly ink: 'soft' | 'faint' | null;
  /** The animated fades over it, whose values its α takes each frame. */
  readonly pulses: readonly Pulse[];
  /** The sheer it lies under, by index, whose share its α takes at each pixel; 0 none. */
  readonly sheer: number;
  /** The shimmering instrument it is, whose labels its α takes at each pixel; else none. */
  readonly label: FadeLabel | null;
}

/** A shimmering instrument: its id (whose clock its shimmer runs on), its kind and reading, and its box as laid. */
export interface FadeLabel {
  readonly id: string;
  readonly kind: LedgerMarkKind;
  readonly value: number | null;
  readonly rect: Rect;
}

const meets = (a: Rect, b: Rect) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

const padded = ({ x, y, width, height }: Rect, pad: number): Rect => ({
  x: x - pad,
  y: y - pad,
  width: width + 2 * pad,
  height: height + 2 * pad,
});

/** Every faded region of `laid` and every later cover over one, in paint order. */
export function fadesOf(
  laid: Laid,
  measurer: Measurer,
  direction: Direction,
  pad: number
): FadeRect[] {
  const out: FadeRect[] = [];
  const faded: Rect[] = [];
  // Every rect in paint order, faded or not: what a sheer painted later lies over.
  const walked: FadeRect[] = [];
  const sheers = sheersOf(laid);
  const visit = (
    box: Laid,
    surface: Surface,
    fill: ReturnType<typeof fillOf>,
    over: number,
    tint: FadeRect['ink'],
    pulsing: readonly Pulse[]
  ): void => {
    if (veiled(box) || sheerHides(sheers, box)) return;
    const meta = metaOf(box.element);
    const veil = meta?.role === 'veil' ? meta : null;
    const alpha =
      over * (veil && veil.ink === undefined ? veil.alpha : 1) * (fadeOf(box.element)?.alpha ?? 1);
    const ink = veil?.ink ?? tint;
    const within = meta?.role === 'section' ? meta.surface : surface;
    const ground = groundOf(within, fill);
    const pulses = pulsesUnder(pulsing, box.element);
    // An instrument's strokes carry their own opacity: a shared one joins its α, a shimmering one its labels.
    const instrument = meta?.role === 'instrument' ? meta : null;
    const own = instrument
      ? glyphOpacity(instrument.kind, instrument.value, instrument.shimmer)
      : 1;
    const label: FadeLabel | null =
      instrument?.shimmer && shimmers(instrument.kind)
        ? {
            id: box.element.id ?? `instrument@${box.rect.x},${box.rect.y}`,
            kind: instrument.kind,
            value: instrument.value,
            rect: box.rect,
          }
        : null;
    const order = sheers.order.get(box);
    const sheer = sheers.list.find((one) => one.order === order);
    if (sheer)
      for (const before of walked)
        if (meets(before.rect, sheer.rect)) {
          out.push({ ...before, sheer: sheer.index });
          faded.push(before.rect);
        }
    const whole = coversWhole(box);
    for (const rect of coverRects(box, measurer, direction)) {
      if (alpha * own < 1 || ink !== null || pulses.length > 0 || label !== null) {
        const region: FadeRect = {
          rect: padded(rect, pad),
          alpha: alpha * own,
          ground,
          ink,
          pulses,
          sheer: 0,
          label,
        };
        out.push(region);
        faded.push(region.rect);
        walked.push(region);
      } else {
        const plain: FadeRect = {
          rect,
          alpha: 1,
          ground,
          ink: null,
          pulses: [],
          sheer: 0,
          label: null,
        };
        if (faded.some((region) => meets(region, rect))) out.push(plain);
        walked.push(whole ? plain : { ...plain, rect: padded(rect, pad) });
      }
    }
    if (closes(box)) return;
    const filled = fillOf(box) ?? fill;
    for (const child of box.children) visit(child, within, filled, alpha, ink, pulses);
  };
  visit(laid, 'paper', null, 1, null, []);
  return out;
}

/**
 * The fades as the presenter draws them: each rect's cell of the map, and a
 * table entry for each ground, ink and set of animated fades a faded rect
 * prints under - the map of its ink (the identity for an opacity alone) and
 * its paper - with each entry's animated fades beside the table (entry 0 is
 * none), the sheers the cells lie under, and each shimmering instrument's
 * labels on an entry of its own. Past the table's size a rect draws as
 * none, past the sheers' a rect under none, and past the labels' a glyph
 * unlabelled, each counted.
 */
export function shownFades(
  fades: readonly FadeRect[],
  sheers: readonly SheerAt[],
  rgbOf: (colour: PressColor) => Rgb,
  size: { readonly width: number; readonly height: number },
  cell: number,
  limits: {
    readonly entries: number;
    readonly sheers: number;
    readonly labels: number;
    readonly gate: ShownFades['gate'];
  }
): {
  readonly shown: ShownFades;
  readonly pulses: readonly (readonly Pulse[])[];
  /** Each label's id, in the order of `shown.labels`: whose clock its phases run on. */
  readonly labels: readonly string[];
  readonly dropped: number;
} {
  const keys = new Map<string, number>();
  const entries: { map: Affine; paper: Rgb }[] = [{ map: IDENTITY, paper: [0, 0, 0] }];
  const pulsed: (readonly Pulse[])[] = [[]];
  const labelled: ShownFades['labels'][number][] = [];
  const labelIds: string[] = [];
  let dropped = 0;
  const cells = fades.map(({ rect, alpha, ground, ink, pulses, sheer, label }): FadeCell => {
    const under = sheer <= limits.sheers ? sheer : 0;
    if (under !== sheer) dropped += 1;
    if (alpha >= 1 && ink === null && pulses.length === 0 && under === 0 && label === null)
      return { rect, alpha: 1, entry: 0, sheer: 0 };
    const key = [
      ground.back,
      ground.fore,
      ground.accent,
      ink ?? '',
      label?.id ?? '',
      ...pulses.map(({ id }) => id),
    ].join('|');
    let entry = keys.get(key);
    if (entry === undefined) {
      if (entries.length >= limits.entries) {
        dropped += 1;
        return { rect, alpha: 1, entry: 0, sheer: 0 };
      }
      const inks = {
        back: rgbOf(ground.back),
        fore: rgbOf(ground.fore),
        accent: rgbOf(ground.accent),
      };
      entry = entries.length;
      keys.set(key, entry);
      entries.push({
        map: ink === null ? IDENTITY : paletteMap(inks, { ...inks, fore: rgbOf(INKS[ink]) }),
        paper: inks.back,
      });
      pulsed.push(pulses);
      if (label && labelled.length >= limits.labels) dropped += 1;
      else if (label) {
        labelled.push({ entry, glyph: labelGlyph(label.kind, label.value, label.rect, rect) });
        labelIds.push(label.id);
      }
    }
    return { rect, alpha, entry, sheer: under };
  });
  return {
    shown: {
      cell,
      width: size.width,
      height: size.height,
      cells,
      entries,
      sheers: sheers
        .slice(0, limits.sheers)
        .map(({ rect, sheer }) => ({ rect, alpha: sheer.alpha, feather: sheer.feather })),
      labels: labelled,
      gate: limits.gate,
    },
    pulses: pulsed,
    labels: labelIds,
    dropped,
  };
}
