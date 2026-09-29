import { describe, expect, it } from 'vitest';
import {
  beforeOf,
  columnsOf,
  derivedOf,
  gridOf,
  framesUnder,
  planFrames,
  planOverlay,
  variantNamed,
  variantOf,
  wanted,
  type GridLimits,
  type SectionSpan,
} from './frames';

const limits: GridLimits = { grid: 8, minSide: 64, maxSide: 1536, acrossMax: 2, inkFloor: 32 };
const laptop = gridOf({ width: 1536, height: 960 }, 2.86, limits);
const plain = { crossings: [], smallestInk: 40 };
const sections: SectionSpan[] = [
  { id: 'opening', y: 0, height: 1200, digest: 'a', surface: 'paper', ...plain },
  { id: 'desk', y: 1203, height: 2497, digest: 'b', surface: 'paper', ...plain },
  { id: 'colophon', y: 3700, height: 300, digest: 'c', surface: 'paper-2', ...plain },
];

describe('the grid', () => {
  it("gives a desktop two frames across at the site's lg width, a phone one at its own", () => {
    expect(laptop).toEqual({ scale: 2, width: 3072, height: 1920, frameHeight: 1536 });
    expect(laptop.width / 2.86).toBeGreaterThan(1024);
    const phone = gridOf({ width: 390, height: 844 }, 2.86, limits);
    expect(phone.width).toBe(1112);
    expect(phone.width / 390).toBeCloseTo(phone.scale);
    expect(phone.frameHeight).toBe(1536);
    expect(phone.height).toBeGreaterThan(phone.frameHeight);
  });
});

describe('the columns', () => {
  it('cuts where nothing crosses, nearest the side, on the latent grid', () => {
    expect(columnsOf(3072, [], limits)).toEqual([
      [0, 1536],
      [1536, 3072],
    ]);
    // A headline straddles the middle: the cut moves to its start edge, and the
    // rest, wider than a side, is cut again.
    expect(columnsOf(3072, [[1400, 1700]], limits)).toEqual([
      [0, 1400],
      [1400, 2936],
      [2936, 3072],
    ]);
    expect(columnsOf(3072, [[1401, 1700]], limits)?.[0]).toEqual([0, 1400]);
    // A gutter just under the side: two columns.
    expect(columnsOf(3072, [[1000, 1500]], limits)).toEqual([
      [0, 1536],
      [1536, 3072],
    ]);
  });

  it('finds no cut when a span covers every candidate', () => {
    expect(columnsOf(3072, [[100, 3000]], limits)).toBeNull();
  });
});

describe('the frame plan', () => {
  it('gives every section whole frames of its own, across and down, clipped to its rows', () => {
    const frames = planFrames(sections, laptop, 'he', limits);
    expect(frames.map((f) => `${f.section}#${f.column}.${f.row}`)).toEqual([
      'opening#0.0',
      'opening#1.0',
      'desk#0.0',
      'desk#1.0',
      'desk#0.1',
      'desk#1.1',
      'colophon#0.0',
      'colophon#1.0',
    ]);
    const [, second, third] = frames;
    expect(second!.rect).toEqual({ x: 1536, y: 0, width: 1536, height: 1536 });
    expect(second!.paint).toEqual({ width: 1536, height: 1536 });
    expect(second!.clip).toEqual({ top: 0, bottom: 1200 });
    // The desk starts off the grid: its frame's origin snaps down to it, its clip does not.
    expect(third!.rect.y).toBe(1200);
    expect(third!.clip).toEqual({ top: 1203, bottom: 2736 });
    expect(frames.every((f) => !f.hard)).toBe(true);
  });

  it('paints a section no cut fits at a lower scale when its glyphs allow, else cuts hard', () => {
    const wide: SectionSpan = {
      ...sections[0]!,
      id: 'claim',
      crossings: [[600, 2500]],
      smallestInk: 80,
    };
    const [lowered] = planFrames([wide], laptop, 'he', limits);
    expect(lowered!.rect).toEqual({ x: 0, y: 0, width: 3072, height: 1536 });
    expect(lowered!.paint).toEqual({ width: 1536, height: 768 });
    expect(lowered!.hard).toBe(false);
    const small: SectionSpan = { ...wide, smallestInk: 40 };
    const hard = planFrames([small], laptop, 'he', limits);
    expect(hard.map((f) => f.hard)).toEqual([true, true]);
    expect(hard[1]!.rect.x).toBe(1536);
  });

  it('keys a frame by its section, column, row, size, grid offset, material, digest and salt', () => {
    const [frame] = planFrames(sections, laptop, 'he', limits);
    expect(frame!.key).toBe('opening#0.0@1536x1536+0:paper:a:he');
    const [other] = planFrames([{ ...sections[0]!, digest: 'z' }], laptop, 'he', limits);
    expect(other!.key).not.toBe(frame!.key);
    // The same section three rows lower is another sketch, though on the same grid row.
    const [lower] = planFrames([{ ...sections[0]!, y: 3 }], laptop, 'he', limits);
    expect(lower!.key).toBe('opening#0.0@1536x1536+3:paper:a:he');
  });

  it('asks for the frames under the viewport first, then ahead, then behind, no more than fit', () => {
    const frames = planFrames(sections, laptop, 'he', limits);
    const order = wanted(frames, 1500, 1920, 1).map((f) => `${f.section}#${f.column}.${f.row}`);
    expect(order.slice(0, 4)).toEqual(['desk#0.0', 'desk#1.0', 'desk#0.1', 'desk#1.1']);
    expect(order[order.length - 1]).toBe('opening#1.0');
    expect(wanted(frames, 1500, 1920, 1, 3)).toHaveLength(3);
  });
});

describe('a state variant', () => {
  it('is the frame under a sibling key naming the state and the choice, and names its rest key back', () => {
    const [frame] = planFrames(sections, laptop, 'he', limits);
    const hover = variantOf(frame!, { id: 'nav:about', state: 'hover' });
    expect(hover.key).toBe(`${frame!.key}:s=hover:nav:about`);
    expect({ ...hover, key: frame!.key }).toEqual(frame);
    expect(variantNamed(hover.key)).toEqual({ rest: frame!.key, id: 'nav:about', state: 'hover' });
    // A choice id may carry colons of its own: the state ends at the first.
    const focus = variantOf(frame!, { id: 'desk:next:answer:yes', state: 'focus' });
    expect(variantNamed(focus.key)).toEqual({
      rest: frame!.key,
      id: 'desk:next:answer:yes',
      state: 'focus',
    });
    expect(variantNamed(frame!.key)).toBeNull();
    expect(variantNamed(`${frame!.key}:s=pressed:nav:about`)).toBeNull();
  });

  it('is told from a before frame, whose key names its rest key and the rows it leaves unprinted', () => {
    const [frame] = planFrames(sections, laptop, 'he', limits);
    const before = beforeOf(frame!, ['join:kicker', 'join:headline']);
    expect({ ...before, key: frame!.key }).toEqual(frame);
    expect(derivedOf(before.key)).toEqual({ kind: 'before', rest: frame!.key });
    expect(variantNamed(before.key)).toBeNull();
    // Another set of rows is another painting.
    expect(beforeOf(frame!, ['join:kicker']).key).not.toBe(before.key);
    // An id after a state's marker is the id, whatever it holds.
    const odd = variantOf(frame!, { id: 'x:b=y', state: 'hover' });
    expect(derivedOf(odd.key)).toEqual({
      kind: 'state',
      rest: frame!.key,
      id: 'x:b=y',
      state: 'hover',
    });
    expect(derivedOf(frame!.key)).toBeNull();
  });

  it('repaints the frames a choice crosses: the columns it spans and the rows it lies in, in its space', () => {
    const frames = planFrames(sections, laptop, 'he', limits);
    const name = (f: { section: string; column: number; row: number }) =>
      `${f.section}#${f.column}.${f.row}`;
    // A link in the first column of the desk's second row.
    expect(
      framesUnder(frames, { x: 100, y: 3000, width: 300, height: 40 }, 'document').map(name)
    ).toEqual(['desk#0.1']);
    // A headline across the join, straddling two rows.
    expect(
      framesUnder(frames, { x: 1400, y: 2700, width: 400, height: 100 }, 'document').map(name)
    ).toEqual(['desk#0.0', 'desk#1.0', 'desk#0.1', 'desk#1.1']);
    expect(framesUnder(frames, { x: 100, y: 3000, width: 300, height: 40 }, 'viewport')).toEqual(
      []
    );
  });
});

describe('an overlay root', () => {
  it('is one frame, its box grown to the grid, clipped to the box, in viewport space, keyed by box and digest', () => {
    const frame = planOverlay(
      { id: 'style-control', rect: { x: 46, y: 1700, width: 900, height: 132 }, digest: 'q' },
      'he:riso',
      limits
    );
    expect(frame).toMatchObject({
      section: 'style-control',
      space: 'viewport',
      rect: { x: 40, y: 1696, width: 912, height: 136 },
      paint: { width: 912, height: 136 },
      clip: { top: 1700, bottom: 1832 },
      hard: false,
    });
    expect(frame.key).toBe('overlay:style-control@912x136+40,1696:paper:q:he:riso');
    // Wider than a side: painted at a lower scale over its rect.
    const wide = planOverlay(
      { id: 'dock', rect: { x: 0, y: 0, width: 3072, height: 200 }, digest: 'd' },
      'he',
      limits
    );
    expect(wide.paint).toEqual({ width: 1536, height: 96 });
    expect(wide.rect.width).toBe(3072);
  });
});
