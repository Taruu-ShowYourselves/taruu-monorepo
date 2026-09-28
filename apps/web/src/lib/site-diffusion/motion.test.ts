import { describe, expect, it } from 'vitest';
import {
  displacementOf,
  drawnOf,
  subtract,
  placementOf,
  placerOf,
  pruneSamples,
  rectAt,
  scrollAt,
  WINDOW_CARRIER,
  type Carrier,
  type FramePose,
  type MotionHistory,
  type ScrollerPose,
} from './motion';

const visible = { x: 0, y: 0, width: 1000, height: 500 };
const frame = { width: 2000, height: 1000 };
const dock = { x: 0, y: 450, width: 1000, height: 50 };

describe('placementOf', () => {
  const pose: FramePose = { visible, scroll: { x: 0, y: 300 }, anchors: [dock] };

  it('draws the frame where it was when nothing moved', () => {
    const placed = placementOf(pose, { scroll: { x: 0, y: 300 }, anchors: [dock] }, frame);
    expect(placed.base).toEqual(visible);
    expect(placed.holes).toEqual([dock]);
    expect(placed.pieces).toEqual([
      { source: { x: 0, y: 900, width: 2000, height: 100 }, target: dock },
    ]);
  });

  it('moves the flow with the scroll and keeps a fixed dock where it is', () => {
    const placed = placementOf(pose, { scroll: { x: 0, y: 340 }, anchors: [dock] }, frame);
    expect(placed.base).toEqual({ ...visible, y: -40 });
    expect(placed.holes).toEqual([{ ...dock, y: 410 }]);
    expect(placed.pieces[0]?.target).toEqual(dock);
  });

  it('draws a sticky surface where it is now and drops one that is gone', () => {
    const header = { x: 0, y: 120, width: 1000, height: 60 };
    const withHeader: FramePose = { ...pose, anchors: [header, dock] };
    const placed = placementOf(
      withHeader,
      { scroll: { x: 0, y: 400 }, anchors: [{ ...header, y: 0 }, null] },
      frame
    );
    expect(placed.pieces).toHaveLength(1);
    expect(placed.pieces[0]?.target).toEqual({ ...header, y: 0 });
    expect(placed.holes).toHaveLength(2);
  });
});

describe('placementOf, scroll containers', () => {
  // A horizontal strip in the flow, 400 px wide, scrolled 50 px since the frame.
  const strip: ScrollerPose = {
    box: { x: 100, y: 200, width: 400, height: 60 },
    clip: { x: 100, y: 200, width: 400, height: 60 },
    scroll: { x: 0, y: 0 },
    anchor: null,
  };
  const pose: FramePose = {
    visible,
    scroll: { x: 0, y: 300 },
    anchors: [dock],
    scrollers: [strip],
  };
  const later = { ...strip, scroll: { x: 50, y: 0 } };

  it('shows nothing where content scrolled in, and the rest where it moved to', () => {
    const placed = placementOf(
      pose,
      { scroll: pose.scroll, anchors: [dock], scrollers: [later] },
      frame
    );
    const [blank, content, docked] = placed.pieces;
    expect(blank).toEqual({ target: strip.clip, source: null });
    // Content moved 50 px left: the strip's first 350 px show what was at 150-500.
    expect(content).toEqual({
      target: { x: 100, y: 200, width: 350, height: 60 },
      source: { x: 300, y: 400, width: 700, height: 120 },
    });
    // Anchored surfaces paint over the flow's containers.
    expect(docked?.target).toEqual(dock);
  });

  it('follows the flow and the container at once', () => {
    const moved = {
      ...later,
      box: { ...strip.box, y: 160 },
      clip: { ...strip.clip, y: 160 },
    };
    const placed = placementOf(
      pose,
      { scroll: { x: 0, y: 340 }, anchors: [dock], scrollers: [moved] },
      frame
    );
    expect(placed.pieces[1]?.target).toEqual({
      x: 100,
      y: 160,
      width: 350,
      height: 60,
    });
    expect(placed.pieces[1]?.source).toEqual({
      x: 300,
      y: 400,
      width: 700,
      height: 120,
    });
  });

  it('adds nothing for a container that did not scroll', () => {
    const placed = placementOf(
      pose,
      { scroll: pose.scroll, anchors: [dock], scrollers: [strip] },
      frame
    );
    expect(placed.pieces).toHaveLength(1);
  });

  it('blanks a container a surface covered, and orders one inside a surface after it', () => {
    const under: ScrollerPose = {
      ...strip,
      clip: { x: 0, y: 440, width: 600, height: 40 },
      box: { x: 0, y: 440, width: 600, height: 40 },
    };
    const inDock: ScrollerPose = { ...under, anchor: 0 };
    const withBoth: FramePose = { ...pose, scrollers: [under, inDock] };
    const moved = (s: ScrollerPose) => ({
      box: s.box,
      clip: s.clip,
      scroll: { x: 20, y: 0 },
    });
    const placed = placementOf(
      withBoth,
      {
        scroll: pose.scroll,
        anchors: [dock],
        scrollers: [moved(under), moved(inDock)],
      },
      frame
    );
    const kinds = placed.pieces.map((piece) => (piece.source === null ? 'blank' : 'content'));
    // The flow's container: blank only (the dock was over it); the dock; the dock's own container.
    expect(kinds).toEqual(['blank', 'content', 'blank', 'content']);
    expect(placed.pieces[1]?.target).toEqual(dock);
  });
});

describe('drawnOf', () => {
  it('cuts a box into disjoint parts around what covers it', () => {
    const parts = subtract({ x: 0, y: 0, width: 10, height: 10 }, [
      { x: 2, y: 2, width: 4, height: 4 },
      { x: 4, y: 4, width: 10, height: 10 },
    ]);
    const area = parts.reduce((sum, part) => sum + part.width * part.height, 0);
    expect(area).toBe(100 - 16 - 36 + 4);
  });

  it('draws each part once: the last piece over earlier ones, blanks drawing nothing', () => {
    const drawn = drawnOf(
      {
        base: { x: 0, y: -10, width: 100, height: 100 },
        holes: [],
        pieces: [
          { target: { x: 0, y: 0, width: 50, height: 20 }, source: null },
          {
            target: { x: 0, y: 0, width: 40, height: 20 },
            source: { x: 20, y: 20, width: 80, height: 40 },
          },
        ],
      },
      { width: 200, height: 200 }
    );
    // The content piece whole, the blank's leftover nothing, the base around both.
    expect(drawn[0]).toEqual({
      target: { x: 0, y: 0, width: 40, height: 20 },
      source: { x: 20, y: 20, width: 80, height: 40 },
    });
    const covered = drawn.reduce((sum, { target }) => sum + target.width * target.height, 0);
    expect(covered).toBe(100 * 100 - 50 * 20 + 40 * 20);
  });
});

describe('capture-time geometry', () => {
  const box = (y: number) => ({ x: 0, y, width: 100, height: 20 });
  // The window scrolled 30 px down between 100 and 200; the strip scrolled 40 px right;
  // the sticky masthead stuck at y 0 from y 30.
  const history: MotionHistory<string> = {
    windowScroll: (at) => ({ x: 0, y: at < 150 ? 0 : 30 }),
    scroll: (node, at) => (node === 'strip' && at >= 150 ? { x: 40, y: 0 } : { x: 0, y: 0 }),
    anchor: (node, at) => (node === 'masthead' ? box(at < 150 ? 30 : 0) : null),
  };
  const anchor: Carrier<string> = {
    parent: WINDOW_CARRIER,
    node: 'masthead',
    kind: 'anchor',
    escapes: false,
  };
  const strip: Carrier<string> = {
    parent: WINDOW_CARRIER,
    node: 'strip',
    kind: 'scroll',
    escapes: false,
  };
  const inAnchor: Carrier<string> = {
    parent: anchor,
    node: 'strip',
    kind: 'scroll',
    escapes: false,
  };

  it('moves the flow by the window scroll, a surface by its own motion', () => {
    expect(displacementOf(WINDOW_CARRIER, history, 100, 200)).toEqual({
      x: 0,
      y: -30,
    });
    expect(displacementOf(anchor, history, 100, 200)).toEqual({ x: 0, y: -30 });
    expect(displacementOf(strip, history, 100, 200)).toEqual({
      x: -40,
      y: -30,
    });
    expect(displacementOf(inAnchor, history, 100, 200)).toEqual({
      x: -40,
      y: -30,
    });
  });

  it('places a box measured now where it stood, clipped by its scrollport then', () => {
    const scrollport = (node: string) =>
      node === 'strip' ? { x: 0, y: 70, width: 200, height: 40 } : null;
    const placer = placerOf(history, scrollport, 100, 200);
    // A word 50 px into the strip now stood 40 px further right and 30 px lower.
    expect(placer.placed(strip, { x: 50, y: 75, width: 30, height: 10 })).toEqual({
      x: 90,
      y: 105,
      width: 30,
      height: 10,
    });
    // One that stood past the scrollport's end showed nothing.
    expect(placer.placed(strip, { x: 180, y: 75, width: 30, height: 10 })).toBeNull();
    expect(placer.clipOf(WINDOW_CARRIER)).toBeUndefined();
  });

  it('keeps the size of a box whose fields are accessors, as a DOMRect', () => {
    class Measured {
      constructor(private readonly edges: readonly [number, number, number, number]) {}
      get x() {
        return this.edges[0];
      }
      get y() {
        return this.edges[1];
      }
      get width() {
        return this.edges[2];
      }
      get height() {
        return this.edges[3];
      }
    }
    const placer = placerOf(history, () => null, 100, 200);
    expect(placer.placed(WINDOW_CARRIER, new Measured([10, 20, 30, 40]))).toEqual({
      x: 10,
      y: 50,
      width: 30,
      height: 40,
    });
  });

  it('reads an anchored surface box as it held at a moment', () => {
    const samples = [
      { at: 100, rect: box(30) },
      { at: 200, rect: box(0) },
    ];
    expect(rectAt(samples, 150)).toEqual(box(30));
    expect(rectAt(samples, 250)).toEqual(box(0));
    expect(rectAt([], 250)).toBeNull();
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
