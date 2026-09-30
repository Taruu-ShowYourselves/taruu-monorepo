import { loadYoga, type Yoga } from 'yoga-layout/load';
import { beforeAll, describe, expect, it } from 'vitest';
import { BREATHE, instrument as marks, MARK_BOX } from '@sync/civic/press/ledger-marks';
import { box, ground, instrument, runsOf, sheer, text, veil } from '../components';
import { layout, type Element } from '../layout';
import { VEIL_FLOOR } from '../paint/contract';
import { tableMeasurer } from '../text';
import { fadesOf } from './fades';
import { peakReach, stretchesOf, stretchScale } from './stretches';

let yoga: Yoga;
beforeAll(async () => {
  yoga = await loadYoga();
});

const measurer = tableMeasurer({
  advance: (cp) => (cp === 0x20 ? 0.25 : 0.5),
  metrics: { ascent: 0.8, descent: 0.2 },
});
const WIDTH = MARK_BOX.width * 2;
const at = (top: number, children: readonly Element[]) =>
  box({ position: 'absolute', inset: { top, left: 40 }, width: WIDTH }, children);
const laidOf = (children: readonly Element[]) =>
  layout(
    box({ width: 400, height: 400 }, children),
    { width: 400, direction: 'ltr' },
    yoga,
    measurer
  );
const bars = (named = { id: 'bars', live: true }) => instrument(WIDTH, 'bars', 267, {}, named);
const GRID = 8;
const columnsOf = (...args: Parameters<typeof stretchesOf>) => stretchesOf(...args).columns;

describe('the stretches', () => {
  it("lays a column over each printed rect of a live bars glyph, tiling it, each on its foot with its breath's delay, reading a latent cell past its top", () => {
    const laid = laidOf([at(100, [bars()])]);
    const columns = columnsOf(laid, measurer, 'ltr', GRID);
    expect(columns).toHaveLength(7);
    expect(columns.map(({ delayMs }) => delayMs)).toEqual([0, 450, 900, 450, 1400, 900, 0]);
    expect(new Set(columns.map(({ id }) => id))).toEqual(new Set(['bars']));
    for (const [k, column] of columns.slice(1).entries())
      expect(column.x0).toBeCloseTo(columns[k]!.x1);
    const rects = marks('bars', 267);
    columns.forEach((column, k) => {
      const rect = rects[k]!;
      expect(rect.kind).toBe('rect');
      if (rect.kind !== 'rect') return;
      expect(column.foot).toBeCloseTo(100 + (rect.y + rect.height) * 2);
      expect(column.top).toBeCloseTo(100 + rect.y * 2 - GRID);
    });
  });

  it('cuts the band at the lowest ink above it, and drops a column a later cover meets at its peak, a sheer none', () => {
    const [tallest] = [...columnsOf(laidOf([at(100, [bars()])]), measurer, 'ltr', GRID)].sort(
      (a, b) => a.top - b.top
    );
    const label = text(
      runsOf('a label across the glyph', { family: 'Heebo', weight: 400, sizePx: 20 }),
      {
        lineHeight: 20,
      }
    );
    // A label whose ink ends 3 px above the tallest bar's top.
    const inkBottom = tallest!.top + GRID - 3;
    const laid = laidOf([
      box({ position: 'absolute', inset: { top: inkBottom - 18, left: 0 }, width: 400 }, [label]),
      at(100, [bars()]),
      // A later paper over the first two columns' tops.
      box(
        { position: 'absolute', inset: { top: 0, left: 0 }, width: 40 + WIDTH / 4, height: 150 },
        [ground({ width: 40 + WIDTH / 4, height: 150 }, [])]
      ),
      sheer(
        { alpha: 0.2, feather: { x: 0.1, y: 0.1 } },
        { position: 'absolute', inset: { all: 0 } },
        []
      ),
    ]);
    const columns = columnsOf(laid, measurer, 'ltr', GRID);
    expect(columns.length).toBeLessThan(7);
    expect(columns.length).toBeGreaterThan(0);
    for (const column of columns) expect(column.x0).toBeGreaterThanOrEqual(40 + WIDTH / 4 - 8);
    const cut = columns.find(({ x0 }) => Math.abs(x0 - tallest!.x0) < 1e-9);
    expect(cut?.top).toBeGreaterThan(tallest!.top);
  });

  it("clips a column where a later cover across it begins below its bar's top, as the ballot card lies over the rects' feet", () => {
    const columns = columnsOf(laidOf([at(100, [bars()])]), measurer, 'ltr', GRID);
    const lowest = Math.max(...columns.map(({ top }) => top + GRID));
    const card = Math.ceil(lowest + 2);
    const clipped = columnsOf(
      laidOf([
        at(100, [bars()]),
        box({ position: 'absolute', inset: { top: card, left: 0 }, width: 400, height: 100 }, [
          ground({ width: 400, height: 100 }, []),
        ]),
      ]),
      measurer,
      'ltr',
      GRID
    );
    expect(clipped).toHaveLength(columns.length);
    for (const column of clipped) expect(column.clip).toBe(card);
    for (const column of columns) expect(column.clip).toBe(column.foot);
  });

  it('lays none for a still glyph, an empty reading, a glyph under the floor or in a sheer core', () => {
    const still = laidOf([at(100, [bars({ id: 'card', live: false })])]);
    expect(columnsOf(still, measurer, 'ltr', GRID)).toEqual([]);
    const empty = laidOf([
      at(100, [instrument(WIDTH, 'bars', null, {}, { id: 'empty', live: true })]),
    ]);
    expect(columnsOf(empty, measurer, 'ltr', GRID)).toEqual([]);
    // Its clock starts all the same: the site's rects breathe from when they mount.
    expect(stretchesOf(empty, measurer, 'ltr', GRID).ids).toEqual(['empty']);
    expect(stretchesOf(still, measurer, 'ltr', GRID).ids).toEqual([]);
    const faint = laidOf([at(100, [veil(VEIL_FLOOR / 2, {}, [bars()])])]);
    expect(columnsOf(faint, measurer, 'ltr', GRID)).toEqual([]);
    const washed = laidOf([
      at(180, [bars()]),
      sheer(
        { alpha: 0.9, feather: { x: 0.05, y: 0.05 } },
        { position: 'absolute', inset: { all: 0 } },
        []
      ),
    ]);
    expect(columnsOf(washed, measurer, 'ltr', GRID)).toEqual([]);
  });

  it('breathes each column from its delay on, 1 to its peak and back, alternate, and holds it still under reduced motion', () => {
    const mid = (BREATHE.scale.from + BREATHE.scale.to) / 2;
    expect(stretchScale(450, 449, false)).toBe(1);
    expect(stretchScale(450, 450 + BREATHE.ms / 2, false)).toBeCloseTo(mid);
    expect(stretchScale(450, 450 + BREATHE.ms, false)).toBeCloseTo(BREATHE.scale.to);
    expect(stretchScale(450, 450 + BREATHE.ms * 1.5, false)).toBeCloseTo(mid);
    expect(stretchScale(450, 450 + BREATHE.ms * 2, false)).toBeCloseTo(1);
    expect(stretchScale(0, BREATHE.ms, true)).toBe(1);
  });

  it("gives a breathing glyph's fade its ink at the peak", () => {
    const rect = { x: 40, y: 100, width: WIDTH, height: MARK_BOX.height * 2 };
    const reach = peakReach('bars', 267, rect);
    const tallest = Math.max(
      ...marks('bars', 267).map((stroke) => (stroke.kind === 'rect' ? stroke.height : 0))
    );
    expect(reach.y + reach.height).toBe(rect.y + rect.height);
    expect(reach.y).toBeCloseTo(
      Math.min(rect.y, rect.y + rect.height - tallest * 2 * BREATHE.scale.to)
    );
    const [region] = fadesOf(laidOf([at(100, [bars()])]), measurer, 'ltr', GRID);
    expect(region!.rect.y).toBeCloseTo(reach.y - GRID);
  });
});
