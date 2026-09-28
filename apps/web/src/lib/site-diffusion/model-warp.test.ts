import { describe, expect, it } from 'vitest';
import type { FramePose } from './motion';
import { isBlank, pxScaleOf, rangeOf, warpOf } from './model-warp';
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
    expect((warp?.pieces[0] as { origin: unknown } | undefined)?.origin).toEqual([
      0,
      Math.fround(0.9 * 128),
    ]);
  });

  it('moves the flow with the scroll and keeps the dock where it is', () => {
    const warp = warpOf(pose, { scroll: { x: 0, y: 340 }, anchors: [dock] }, model);
    expect(warp?.base.target).toEqual({ ...visible, y: -40 });
    expect(warp?.holes).toEqual([{ ...dock, y: 410 }]);
    expect(warp?.pieces[0]?.target).toEqual(dock);
  });

  it('leaves a surface that is gone as a hole, with nothing drawn over it', () => {
    const warp = warpOf(pose, { scroll: { x: 0, y: 300 }, anchors: [null] }, model);
    expect(warp?.holes).toHaveLength(1);
    expect(warp?.pieces).toEqual([]);
  });

  it('gives no warp rather than a wrong one past the anchor limit', () => {
    const anchors = Array.from({ length: SITE_DIFFUSION.printMaxAnchors + 1 }, () => dock);
    expect(warpOf({ ...pose, anchors }, { scroll: pose.scroll, anchors }, model)).toBeNull();
  });

  it("blanks where a container's content scrolled in, and gives up past the scroll limit", () => {
    const port = { x: 0, y: 100, width: 400, height: 50 };
    const scroller = {
      box: port,
      clip: port,
      scroll: { x: 0, y: 0 },
      anchor: null,
    };
    const moved = { box: port, clip: port, scroll: { x: 30, y: 0 } };
    const posed: FramePose = { ...pose, scrollers: [scroller] };
    const warp = warpOf(posed, { scroll: pose.scroll, anchors: [dock], scrollers: [moved] }, model);
    expect(warp?.pieces.map(isBlank)).toEqual([true, false, false]);
    const many = Array.from({ length: SITE_DIFFUSION.printMaxScrolled + 1 }, () => scroller);
    const manyNow = many.map(() => moved);
    expect(
      warpOf(
        { ...pose, scrollers: many },
        { scroll: pose.scroll, anchors: [dock], scrollers: manyNow },
        model
      )
    ).toBeNull();
  });
});

describe('rangeOf', () => {
  it('takes the pixels whose centres fall in a box', () => {
    const size = { width: 100, height: 50 };
    const scale = pxScaleOf({ x: 0, y: 0, width: 200, height: 100 }, size);
    // Centres at 1, 3, 5, …: a box from 2 to 7 holds pixels 1, 2 (centres 3, 5).
    expect(
      rangeOf(
        { x: 2, y: 2, width: 5, height: 5 },
        { x: 0, y: 0, width: 200, height: 100 },
        scale,
        size
      )
    ).toEqual([1, 1, 3, 3]);
    // A centre on the leading edge is in; on the trailing edge, out.
    expect(
      rangeOf(
        { x: 1, y: 1, width: 2, height: 2 },
        { x: 0, y: 0, width: 200, height: 100 },
        scale,
        size
      )
    ).toEqual([0, 0, 1, 1]);
  });
});
