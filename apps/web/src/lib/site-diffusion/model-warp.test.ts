import { describe, expect, it } from 'vitest';
import type { FramePose } from './motion';
import { warpOf } from './model-warp';
import { SITE_DIFFUSION } from './params';

const visible = { x: 0, y: 0, width: 1000, height: 500 };
const dock = { x: 0, y: 450, width: 1000, height: 50 };
const pose: FramePose = { visible, scroll: { x: 0, y: 300 }, anchors: [dock] };
const model = { width: 256, height: 128 };

describe('warpOf', () => {
  it('maps a still page onto the model by the contract scale', () => {
    const warp = warpOf(pose, { scroll: { x: 0, y: 300 }, anchors: [dock] }, model);
    expect(warp?.base).toEqual({
      target: visible,
      origin: [0, 0],
      scale: [Math.fround(256 / 1000), Math.fround(128 / 500)],
    });
    expect(warp?.patches[0]?.origin).toEqual([0, Math.fround(0.9 * 128)]);
  });

  it('moves the flow with the scroll and keeps the dock where it is', () => {
    const warp = warpOf(pose, { scroll: { x: 0, y: 340 }, anchors: [dock] }, model);
    expect(warp?.base.target).toEqual({ ...visible, y: -40 });
    expect(warp?.holes).toEqual([{ ...dock, y: 410 }]);
    expect(warp?.patches[0]?.target).toEqual(dock);
  });

  it('leaves a surface that is gone as a hole, with nothing drawn over it', () => {
    const warp = warpOf(pose, { scroll: { x: 0, y: 300 }, anchors: [null] }, model);
    expect(warp?.holes).toHaveLength(1);
    expect(warp?.patches).toEqual([]);
  });

  it('gives no warp rather than a wrong one past the anchor limit', () => {
    const anchors = Array.from({ length: SITE_DIFFUSION.printMaxAnchors + 1 }, () => dock);
    expect(warpOf({ ...pose, anchors }, { scroll: pose.scroll, anchors }, model)).toBeNull();
  });
});
