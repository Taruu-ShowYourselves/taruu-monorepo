import { describe, expect, it } from 'vitest';
import { placementOf, pruneSamples, scrollAt, type FramePose } from './motion';

const visible = { x: 0, y: 0, width: 1000, height: 500 };
const frame = { width: 2000, height: 1000 };
const dock = { x: 0, y: 450, width: 1000, height: 50 };

describe('placementOf', () => {
  const pose: FramePose = { visible, scroll: { x: 0, y: 300 }, anchors: [dock] };

  it('draws the frame where it was when nothing moved', () => {
    const placed = placementOf(pose, { scroll: { x: 0, y: 300 }, anchors: [dock] }, frame);
    expect(placed.base).toEqual(visible);
    expect(placed.holes).toEqual([dock]);
    expect(placed.patches).toEqual([
      { source: { x: 0, y: 900, width: 2000, height: 100 }, target: dock },
    ]);
  });

  it('moves the flow with the scroll and keeps a fixed dock where it is', () => {
    const placed = placementOf(pose, { scroll: { x: 0, y: 340 }, anchors: [dock] }, frame);
    expect(placed.base).toEqual({ ...visible, y: -40 });
    expect(placed.holes).toEqual([{ ...dock, y: 410 }]);
    expect(placed.patches[0]?.target).toEqual(dock);
  });

  it('draws a sticky surface where it is now and drops one that is gone', () => {
    const header = { x: 0, y: 120, width: 1000, height: 60 };
    const withHeader: FramePose = { ...pose, anchors: [header, dock] };
    const placed = placementOf(
      withHeader,
      { scroll: { x: 0, y: 400 }, anchors: [{ ...header, y: 0 }, null] },
      frame
    );
    expect(placed.patches).toHaveLength(1);
    expect(placed.patches[0]?.target).toEqual({ ...header, y: 0 });
    expect(placed.holes).toHaveLength(2);
  });
});

describe('scroll history', () => {
  const samples = [
    { at: 100, x: 0, y: 0 },
    { at: 200, x: 0, y: 50 },
    { at: 300, x: 0, y: 120 },
  ];

  it('answers the scroll that held at a moment', () => {
    expect(scrollAt(samples, 50)).toEqual({ x: 0, y: 0 });
    expect(scrollAt(samples, 250)).toEqual({ x: 0, y: 50 });
    expect(scrollAt(samples, 999)).toEqual({ x: 0, y: 120 });
  });

  it('keeps what a pending frame may still ask about, and the scroll at the horizon', () => {
    expect(pruneSamples(samples, 400, 150)).toEqual(samples.slice(1));
    expect(pruneSamples(samples, 10_000, 150)).toEqual(samples.slice(-1));
  });
});
