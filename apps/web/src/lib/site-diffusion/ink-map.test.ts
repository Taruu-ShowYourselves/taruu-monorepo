import { describe, expect, it } from 'vitest';
import {
  inkMapOf,
  visibleArea,
  withinHeaderBytes,
  type CaptureGeometry,
  type InkMark,
} from './ink-map';

const capture: CaptureGeometry = {
  visible: { x: 0, y: 0, width: 1024, height: 512 },
  frame: { width: 512, height: 256 },
  scroll: { x: 0, y: 1000 },
};

describe('visibleArea', () => {
  it('clips the root to the viewport', () => {
    expect(
      visibleArea({ x: 0, y: -900, width: 1200, height: 5000 }, { width: 1024, height: 700 })
    ).toEqual({
      x: 0,
      y: 0,
      width: 1024,
      height: 700,
    });
  });
});

describe('inkMapOf', () => {
  it('scales marks into frame px, rounding outward, in paint order', () => {
    const marks: InkMark[] = [
      { kind: 'drum', drum: 1, rect: { x: 11, y: 11, width: 100, height: 40 } },
      { kind: 'image', rect: { x: 200, y: 100, width: 300, height: 200 } },
      { kind: 'drum', drum: 0, rect: { x: 20, y: 20, width: 10, height: 10 } },
    ];
    expect(inkMapOf(marks, capture, 100)).toEqual({
      regions: [
        [1, 5, 5, 51, 21],
        [0, 10, 10, 5, 5],
      ],
      images: [[100, 50, 150, 100]],
      origin: [0, 500],
    });
  });

  it('clips to the frame and drops what is off it', () => {
    const marks: InkMark[] = [
      { kind: 'drum', drum: 2, rect: { x: -50, y: 480, width: 100, height: 100 } },
      { kind: 'drum', drum: 2, rect: { x: 0, y: 900, width: 100, height: 100 } },
    ];
    expect(inkMapOf(marks, capture, 100).regions).toEqual([[2, 0, 240, 25, 16]]);
  });

  it('keeps meaning over photographs when the budget runs out', () => {
    const rect = { x: 0, y: 0, width: 10, height: 10 };
    const marks: InkMark[] = [
      { kind: 'image', rect },
      { kind: 'drum', drum: 1, rect },
      { kind: 'drum', drum: 2, rect },
    ];
    const map = inkMapOf(marks, capture, 2);
    expect(map.regions).toHaveLength(2);
    expect(map.images).toHaveLength(0);
  });
});

describe("inkMapOf, the DOM's marks", () => {
  const rect = (x: number) => ({ x, y: 0, width: 10, height: 10 });

  it('lists marks and occluders in paint order, dropping occluders that cover nothing', () => {
    const marks: InkMark[] = [
      { kind: 'occluder', rect: rect(0) },
      { kind: 'mark', rect: rect(20) },
      { kind: 'occluder', rect: rect(40) },
      { kind: 'mark', rect: rect(60) },
    ];
    expect(inkMapOf(marks, capture, 100).marks).toEqual([
      [1, 10, 0, 5, 5],
      [0, 20, 0, 5, 5],
      [1, 30, 0, 5, 5],
    ]);
  });

  it('keeps the tail - the topmost surfaces - over budget, and says nothing without marks', () => {
    const marks: InkMark[] = [0, 20, 40].map((x) => ({
      kind: 'mark',
      rect: rect(x),
    }));
    expect(inkMapOf(marks, capture, 2).marks).toEqual([
      [1, 10, 0, 5, 5],
      [1, 20, 0, 5, 5],
    ]);
    expect(inkMapOf([{ kind: 'occluder', rect: rect(0) }], capture, 2)).not.toHaveProperty('marks');
  });
});

describe('withinHeaderBytes', () => {
  const inkMap = inkMapOf(
    [0, 20, 40, 60].map((x) => ({
      kind: 'mark',
      rect: { x, y: 0, width: 10, height: 10 },
    })),
    capture,
    100
  );
  const header = { type: 'restyle', revision: 1, inkMap };
  const bytes = (value: unknown) => new TextEncoder().encode(JSON.stringify(value)).length;

  it('drops marks from the head until the header fits', () => {
    const fitted = withinHeaderBytes(header, bytes(header) - 10);
    expect(fitted?.inkMap.marks).toEqual(inkMap.marks?.slice(-3));
    expect(bytes(fitted)).toBeLessThanOrEqual(bytes(header) - 10);
    expect(withinHeaderBytes(header, bytes(header))).toEqual(header);
  });

  it('refuses a header that cannot fit even without marks', () => {
    expect(withinHeaderBytes(header, 10)).toBeNull();
  });
});
