import { loadYoga, type Yoga } from 'yoga-layout/load';
import { beforeAll, describe, expect, it } from 'vitest';
import { box, dot, sheer, type Sheer } from '../components';
import { layout, walk, type Element } from '../layout';
import { tableMeasurer } from '../text';
import { sheerHides, sheersOf, sheerShare } from './sheer';

let yoga: Yoga;
beforeAll(async () => {
  yoga = await loadYoga();
});

const measurer = tableMeasurer({
  advance: (cp) => (cp === 0x20 ? 0.25 : 0.5),
  metrics: { ascent: 0.8, descent: 0.2 },
});

/** The claim's wash: the paper at 0.74, its edges dissolving over 13% of its width and 15% of its height. */
const WASH: Sheer = { alpha: 0.74, feather: { x: 0.13, y: 0.15 } };
const at = (top: number, left: number, children: readonly Element[]) =>
  box({ position: 'absolute', inset: { top, left } }, children);
const laidOf = (children: readonly Element[]) =>
  layout(
    box({ width: 1000, height: 1000 }, children),
    { width: 1000, direction: 'ltr' },
    yoga,
    measurer
  );

describe('a sheer paper', () => {
  const rect = { x: 0, y: 0, width: 1000, height: 1000 };

  it('shows what lies under it at 1 - alpha h v: whole off its box, 1 - alpha in its core, along the ramps between', () => {
    expect(sheerShare({ rect, sheer: WASH }, -10, 500)).toBe(1);
    expect(sheerShare({ rect, sheer: WASH }, 500, 500)).toBeCloseTo(0.26);
    // Halfway up the horizontal ramp, in the vertical core.
    expect(sheerShare({ rect, sheer: WASH }, 65, 500)).toBeCloseTo(1 - 0.74 * 0.5);
    // The ramps intersect: their product at a corner.
    expect(sheerShare({ rect, sheer: WASH }, 65, 75)).toBeCloseTo(1 - 0.74 * 0.25);
  });

  it('hides an ink box painted before it where the share at its centre falls under the floor, whole, and none painted after it', () => {
    const laid = laidOf([
      at(500, 500, [dot(10, 'red', {}, { id: 'core' })]),
      at(500, 5, [dot(10, 'red', {}, { id: 'edge' })]),
      box({ position: 'absolute', inset: { all: 0 } }, [], {}),
      sheer(WASH, { position: 'absolute', inset: { all: 0 } }, []),
      at(500, 500, [dot(10, 'red', {}, { id: 'over' })]),
    ]);
    const sheers = sheersOf(laid);
    expect(sheers.list).toHaveLength(1);
    const hidden = [...walk(laid)]
      .filter((one) => one.element.id !== undefined && sheerHides(sheers, one))
      .map((one) => one.element.id);
    expect(hidden).toEqual(['core']);
  });
});
