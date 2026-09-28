import { describe, expect, it } from 'vitest';
import {
  groundsOf,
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
      {
        kind: 'drum',
        drum: 2,
        rect: { x: -50, y: 480, width: 100, height: 100 },
      },
      {
        kind: 'drum',
        drum: 2,
        rect: { x: 0, y: 900, width: 100, height: 100 },
      },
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
    // A separation must know its text is not all vouched for (phase H).
    expect(inkMapOf(marks, capture, 2).marksClipped).toBe(true);
    expect(inkMapOf(marks, capture, 3)).not.toHaveProperty('marksClipped');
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

  it('drops marks from the head until the header fits, and says so', () => {
    const fitted = withinHeaderBytes(header, bytes(header) - 10);
    // Ten bytes over, and the flag takes room of its own: three marks give way.
    expect(fitted?.inkMap.marks).toEqual(inkMap.marks?.slice(-1));
    expect(fitted?.inkMap.marksClipped).toBe(true);
    expect(bytes(fitted)).toBeLessThanOrEqual(bytes(header) - 10);
    expect(withinHeaderBytes(header, bytes(header))).toEqual(header);
  });

  it('refuses a header that cannot fit even without marks', () => {
    expect(withinHeaderBytes(header, 10)).toBeNull();
  });
});

describe('groundsOf (phase G)', () => {
  const rect = (x: number, y: number, width: number, height: number) => ({
    x,
    y,
    width,
    height,
  });

  it('places grounds on the frame by pixel centres, indexing each key by first appearance', () => {
    const placed = groundsOf(
      [
        { key: 'card', rect: rect(11, 11, 100, 40) },
        { key: null, rect: rect(200, 100, 300, 200) },
        { key: 'band', rect: rect(-50, 480, 100, 100) },
        { key: 'card', rect: rect(0, 900, 100, 100) },
        { key: 'card', rect: rect(600, 20, 50, 50) },
        { key: 'root', rect: rect(700, 20, 10, 10) },
      ],
      capture,
      100,
      'root'
    );
    expect(placed.keys).toEqual(['root', 'card', 'band']);
    expect(placed.boxes).toEqual([
      [1, 6, 6, 50, 20],
      [255, 100, 50, 150, 100],
      [2, 0, 240, 25, 16],
      [1, 300, 10, 25, 25],
      [0, 350, 10, 5, 5],
    ]);
  });

  it('keeps the topmost boxes, and reads keys past the plane’s last index as the root', () => {
    const many = Array.from({ length: 300 }, (_, i) => ({
      key: `k${i}`,
      rect: rect(i, 0, 2, 2),
    }));
    const placed = groundsOf(many, capture, 1000, '');
    expect(placed.keys).toHaveLength(255);
    expect(placed.boxes[253][0]).toBe(254);
    expect(placed.boxes[254][0]).toBe(0);
    expect(groundsOf(many, capture, 2, '').boxes.map(([index]) => index)).toEqual([1, 2]);
  });
});

describe('withinHeaderBytes with grounds (phase G)', () => {
  it('keeps the DOM’s marks first, its grounds giving way from the head', () => {
    const inkMap = {
      regions: [],
      images: [],
      origin: [0, 0] as [number, number],
      marks: [
        [1, 0, 0, 10, 10],
        [1, 1, 1, 10, 10],
      ] as [0 | 1, number, number, number, number][],
      grounds: [
        [1, 0, 0, 10, 10],
        [2, 5, 5, 10, 10],
      ] as [number, number, number, number, number][],
    };
    const header = { type: 'restyle', inkMap };
    const full = new TextEncoder().encode(JSON.stringify(header)).length;
    expect(withinHeaderBytes(header, full)).toEqual(header);
    const trimmed = withinHeaderBytes(header, full - 'x[1,0,0,10,10]'.length);
    expect(trimmed?.inkMap.marks).toEqual(inkMap.marks);
    expect(trimmed?.inkMap.grounds).toEqual([[2, 5, 5, 10, 10]]);
  });
});
