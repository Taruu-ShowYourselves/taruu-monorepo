import { describe, expect, it } from 'vitest';
import { IDENTITY } from '../engine/motion';
import { RUNTIME } from './limits';
import { drawOrder, poseSlots, poseUniforms, type Shown, type ShownPose } from './present';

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
