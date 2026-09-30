import { loadYoga, type Yoga } from 'yoga-layout/load';
import { beforeAll, describe, expect, it } from 'vitest';
import { column, instrument, paragraph, row, theme, withId } from '../components';
import { layout, type Element, type Laid, type Rect } from '../layout';
import { subtreeInk } from '../paint/inked';
import { tableMeasurer } from '../text';
import {
  damageOf,
  digestOf,
  extentOf,
  patchSide,
  repaintOf,
  type PatchLimits,
  type Repaint,
} from './damage';

let yoga: Yoga;
beforeAll(async () => {
  yoga = await loadYoga();
});

const measurer = tableMeasurer({
  advance: (cp) => (cp === 0x20 ? 0.25 : 0.5),
  metrics: { ascent: 0.8, descent: 0.2 },
});
const t = theme('he', 0.72);
const lay = (element: Element): Laid =>
  layout(element, { width: 800, direction: 'rtl' }, yoga, measurer);

/** A desk: a headline, a fixed-size tally, a gauge, a footnote. */
const desk = (tally: string, value: number, footnote = 'נספר עד כה') =>
  column({ width: 800, gap: t.space(6), padding: t.space(6) }, [
    paragraph(t, 'ההצבעה בעירייה', { id: 'headline', step: 3 }),
    row({ gap: t.space(4) }, [
      withId(column({ width: 240, height: 120 }, [paragraph(t, tally, { id: 'count' })]), 'tally'),
      instrument(96, 'bars', value),
    ]),
    paragraph(t, footnote, { id: 'footnote' }),
  ]);

describe('damage', () => {
  it('finds nothing where nothing changed, and the digest agrees', () => {
    const before = lay(desk('412 קולות', 207));
    const after = lay(desk('412 קולות', 207));
    expect(damageOf(before, after)).toEqual({ kind: 'none' });
    expect(digestOf(after)).toBe(digestOf(before));
  });

  it('carries a changed count up to the lowest box whose rect holds', () => {
    const before = lay(desk('412 קולות', 207));
    const after = lay(desk('413 קולות', 207));
    const damage = damageOf(before, after);
    expect(damage.kind).toBe('boxes');
    if (damage.kind !== 'boxes') return;
    expect(damage.roots.map((root) => root.after.element.id)).toEqual(['count']);
    expect(digestOf(after)).not.toBe(digestOf(before));
  });

  it("sees what the sketch prints beyond words: an instrument's value", () => {
    const before = lay(desk('412 קולות', 207));
    const after = lay(desk('412 קולות', 318));
    const damage = damageOf(before, after);
    expect(damage.kind).toBe('boxes');
    if (damage.kind !== 'boxes') return;
    expect(damage.roots).toHaveLength(1);
    expect(damage.roots[0]?.after.rect).toEqual(damage.roots[0]?.before.rect);
    expect(digestOf(after)).not.toBe(digestOf(before));
  });

  it('holds a change inside a fixed box to that box, and reflows one that moves the section', () => {
    const before = lay(desk('412', 207));
    const longer = lay(desk('412 קולות מתוך אלף ומאתיים ושלושים בעיר כולה', 207));
    const inside = damageOf(before, longer);
    expect(inside.kind).toBe('boxes');
    if (inside.kind === 'boxes')
      expect(inside.roots.map((root) => root.after.element.id)).toEqual(['tally']);
    const wrapped = lay(
      desk('412', 207, 'נספר עד כה, מתוך כל הקלפיות שנפתחו בעיר, בכל השכונות ובכל הרחובות כולם')
    );
    expect(damageOf(before, wrapped)).toEqual({ kind: 'reflow' });
  });

  it('bounds a damage by the ink it held and holds', () => {
    const before = lay(desk('412 קולות', 207));
    const after = lay(desk('9', 207));
    const damage = damageOf(before, after);
    if (damage.kind !== 'boxes') throw new Error(damage.kind);
    const [root] = damage.roots;
    if (!root) throw new Error('no root');
    const extent = extentOf(root, measurer, 'rtl');
    const was = subtreeInk(root.before, measurer, 'rtl');
    expect(was.length).toBeGreaterThan(0);
    for (const ink of [...was, ...subtreeInk(root.after, measurer, 'rtl')]) {
      expect(extent && ink.x >= extent.x && ink.x + ink.width <= extent.x + extent.width).toBe(
        true
      );
    }
  });
});

const LIMITS: PatchLimits = { grid: 8, minSide: 64, maxSide: 1536, feather: 32, minFeather: 8 };
const FRAME: Rect = { x: 0, y: 1536, width: 1440, height: 900 };

const patchOf = (repaint: Repaint) => {
  if (repaint.kind !== 'patch') throw new Error(repaint.kind);
  return repaint.patch;
};

/** A patch's promise: no ink crosses its edge, and each blending edge has its feather of bare paper inside it. */
const expectBare = (patch: ReturnType<typeof patchOf>, ink: readonly Rect[]) => {
  const { rect, feathers } = patch;
  for (const mark of ink.map((m) => ({ ...m, x: m.x - FRAME.x, y: m.y - FRAME.y }))) {
    const overlaps =
      mark.x < rect.x + rect.width &&
      mark.x + mark.width > rect.x &&
      mark.y < rect.y + rect.height &&
      mark.y + mark.height > rect.y;
    if (!overlaps) continue;
    expect(mark.x - rect.x).toBeGreaterThanOrEqual(feathers.left);
    expect(mark.y - rect.y).toBeGreaterThanOrEqual(feathers.top);
    expect(rect.x + rect.width - (mark.x + mark.width)).toBeGreaterThanOrEqual(feathers.right);
    expect(rect.y + rect.height - (mark.y + mark.height)).toBeGreaterThanOrEqual(feathers.bottom);
  }
};

describe('repaintOf', () => {
  it('leaves a frame no extent reaches untouched', () => {
    const extent = { x: 100, y: 100, width: 80, height: 40 };
    expect(repaintOf(FRAME, [extent], [extent], LIMITS)).toEqual({ kind: 'untouched' });
  });

  it('patches a count in bare paper at a compiled shape, on the grid, feathered whole inside the frame', () => {
    const extent = { x: 603, y: 1836, width: 90, height: 37 };
    const patch = patchOf(repaintOf(FRAME, [extent], [extent], LIMITS));
    const { rect, feathers } = patch;
    for (const side of [rect.width, rect.height]) expect(side).toBe(patchSide(side, 1e9, LIMITS));
    for (const edge of [rect.x, rect.y]) expect(edge % LIMITS.grid).toBe(0);
    expect(feathers).toEqual({ top: 32, right: 32, bottom: 32, left: 32 });
    expectBare(patch, [extent]);
  });

  it('moves or grows past ink that would cross its edge, before or after', () => {
    const extent = { x: 600, y: 1836, width: 90, height: 37 };
    const label = { x: 600 + 90 + 12, y: 1840, width: 60, height: 30 };
    const beyond = { x: 900, y: 1836, width: 200, height: 37 };
    const ink = [extent, label, beyond];
    const patch = patchOf(repaintOf(FRAME, [extent], ink, LIMITS));
    expectBare(patch, ink);
    for (const side of ['top', 'right', 'bottom', 'left'] as const)
      expect(patch.feathers[side]).toBeGreaterThanOrEqual(LIMITS.minFeather);
  });

  it('blends over the paper between lines set closer than the feather', () => {
    const extent = { x: 400, y: 1836, width: 600, height: 40 };
    // A column of lines 14 px apart, the changed one among them.
    const lines = Array.from({ length: 12 }, (_, k) => ({
      x: 400,
      y: 1600 + k * 54,
      width: 600,
      height: 40,
    }));
    const ink = [...lines, extent];
    const patch = patchOf(repaintOf(FRAME, [extent], ink, LIMITS));
    expectBare(patch, ink);
    expect(patch.rect.height).toBeLessThan(FRAME.height);
    for (const side of ['top', 'bottom'] as const)
      expect(patch.feathers[side]).toBeGreaterThanOrEqual(LIMITS.minFeather);
  });

  it("lies flush on the frame's edge without a blend there", () => {
    const extent = { x: 8, y: 1540, width: 60, height: 30 };
    const { rect, feathers } = patchOf(repaintOf(FRAME, [extent], [extent], LIMITS));
    expect([rect.x, rect.y]).toEqual([0, 0]);
    expect([feathers.top, feathers.left]).toEqual([0, 0]);
    expect(Math.min(feathers.right, feathers.bottom)).toBeGreaterThan(0);
  });

  it('repaints whole where no bare paper holds a blend: a plate under the count', () => {
    const extent = { x: 603, y: 1836, width: 90, height: 37 };
    const field = { x: 0, y: 1536, width: 1440, height: 900 };
    expect(repaintOf(FRAME, [extent], [extent, field], LIMITS)).toEqual({ kind: 'whole' });
  });
});
