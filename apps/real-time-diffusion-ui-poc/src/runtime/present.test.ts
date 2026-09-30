import { describe, expect, it } from 'vitest';
import { IDENTITY } from '../engine/motion';
import { RUNTIME } from './limits';
import {
  drawOrder,
  fadePulseData,
  handoffUniforms,
  loopData,
  poseSlots,
  poseUniforms,
  stretchData,
  type Shown,
  type ShownPose,
  type ShownStretch,
} from './present';

const frame = (layer: number, stack: number, covers = stack > 0): Shown => ({
  held: { layer },
  rect: { x: 0, y: 0, width: 10, height: 10 },
  clip: { top: 0, bottom: 10 },
  weight: 1,
  covers,
  stack,
});

describe('the draw order', () => {
  it('reads the highest stack first, whatever order the keyframes arrived in', () => {
    const order = drawOrder([frame(0, 0), frame(1, 2), frame(2, 1), frame(3, 0), frame(4, 2)]);
    expect(order.map(({ held }) => held.layer)).toEqual([1, 4, 2, 0, 3]);
  });

  it('keeps the order given within a stack: a predecessor before the successor over it', () => {
    const order = drawOrder([frame(5, 1), frame(6, 1)]);
    expect(order.map(({ held }) => held.layer)).toEqual([5, 6]);
  });
});

const pose = (over: Partial<ShownPose>): ShownPose => ({
  space: 'document',
  clip: false,
  paper: [255, 255, 255],
  opacity: 1,
  underlay: false,
  body: { x: 0, y: 0, width: 10, height: 10 },
  box: { x: 0, y: 0, width: 10, height: 10 },
  move: { x: 0, y: 0, scale: 1, rotate: 0 },
  rest: IDENTITY,
  variant: IDENTITY,
  ...over,
});

describe('the pose uniforms', () => {
  it("pack each pose's flags as the floor and its opacity in the share below the next", () => {
    const cases = [
      { over: {}, flags: 0, opacity: 1 },
      { over: { space: 'viewport' as const, opacity: 0.6 }, flags: 1, opacity: 0.6 },
      { over: { clip: true, opacity: 0 }, flags: 2, opacity: 0 },
      { over: { clip: true, underlay: true, opacity: 0.25 }, flags: 6, opacity: 0.25 },
      { over: { clip: true, underlay: true, opacity: 1 }, flags: 6, opacity: 1 },
    ];
    const { paper } = poseUniforms(
      cases.map(({ over }) => pose(over)),
      cases.length
    );
    cases.forEach(({ flags, opacity }, i) => {
      const w = paper[i * 4 + 3]!;
      expect(Math.floor(w)).toBe(flags);
      expect((w - Math.floor(w)) / 0.5).toBeCloseTo(opacity, 6);
    });
  });

  it("hold as many poses as the device's fragment uniforms allow, up to the budget", () => {
    // WebGL2's guaranteed 224 vectors beside the layers.
    expect(poseSlots(224)).toBe(12);
    expect(poseSlots(4096)).toBe(RUNTIME.present.poses);
  });
});

describe('the handoff uniforms', () => {
  it('are off where none runs: no lag, unit scale, no shade', () => {
    const { move, shade } = handoffUniforms(null);
    expect([...move]).toEqual([0, 1, 0, 0]);
    expect(shade[3]).toBe(0);
  });

  it("pack the stage's lag, the site layer's scale and pivot, the shadow, its ink and the stage's edge", () => {
    const { move, shade, ink, edge } = handoffUniforms({
      pose: {
        lag: 120,
        scale: 0.985,
        pivot: { x: 1536, y: 400 },
        shadow: { offset: -60, sigma: 90, alpha: 0.12 },
      },
      shade: [255, 0, 0],
      siteTop: 2400,
      bare: { above: 300, below: 120 },
    });
    expect([...move]).toEqual([120, Math.fround(0.985), 1536, 400]);
    expect([...shade]).toEqual([-60, 90, Math.fround(0.12), 1]);
    expect([...ink]).toEqual([1, 0, 0, 1]);
    expect([...edge]).toEqual([2400, 300, 120, 0]);
  });
});

describe('the fade factors', () => {
  it("hold each entry's factor up to the table's size, four a vector, and 1 past them", () => {
    const { fadeEntries } = RUNTIME.present;
    const data = fadePulseData([1, 0.68, 0.5]);
    expect(data.length).toBe(Math.ceil(fadeEntries / 4) * 4);
    expect([...data.slice(0, 4)].map((v) => Number(v.toFixed(2)))).toEqual([1, 0.68, 0.5, 1]);
    expect(
      fadePulseData(new Array<number>(fadeEntries + 3).fill(0.5)).every((v) => v === 0.5)
    ).toBe(true);
  });
});

describe('the stretch columns', () => {
  const column = (k: number): ShownStretch => ({
    x0: k,
    x1: k + 1,
    foot: 30,
    top: 10,
    clip: 25,
    paper: [255, 0, 51],
    scale: 1.07,
  });

  it("hold each column's bounds, then its paper and scale, then its clip, up to the block's size, and its count in the head", () => {
    const { stretches } = RUNTIME.present;
    const data = stretchData([column(0), column(5)]);
    expect(data.length).toBe(stretches * 3 * 4);
    expect([...data.slice(4, 8)]).toEqual([5, 6, 30, 10]);
    expect(
      [...data.slice(stretches * 4, stretches * 4 + 4)].map((v) => Number(v.toFixed(2)))
    ).toEqual([1, 0, 0.2, 1.07]);
    expect(data[2 * stretches * 4 + 4]).toBe(25);
    // Past the block's size a column is not held.
    const many = Array.from({ length: stretches + 2 }, (_, k) => column(k));
    expect(stretchData(many)[(stretches - 1) * 4]).toBe(stretches - 1);
    const head = new Int32Array(loopData([], undefined, stretches + 2).data, 0, 4);
    expect([...head]).toEqual([0, stretches, 0, 0]);
  });
});
