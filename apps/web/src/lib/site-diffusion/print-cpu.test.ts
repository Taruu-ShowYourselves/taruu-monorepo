import { describe, expect, it } from 'vitest';
import goldens from './__fixtures__/print-goldens.json';
import { bytesOf, float32Of } from './__fixtures__/decode';
import type { InkMapHeader } from './ink-map';
import { clearOf, grown, screenDot, separateCpu, type Rgb } from './print-cpu';
import { tileOf } from './print-tile';
import { upscaleBilinear } from './print-upscale';

const rgb = (colour: number[]): Rgb => [colour[0], colour[1], colour[2]];

type Golden = (typeof goldens.cases)[number];

/** Texture cases: the model's frame, enlarged by the contract's own resampling. */
const generatedOf = (golden: Golden) => {
  const { model, modelWidth, modelHeight } = golden;
  if (model === undefined || modelWidth === undefined || modelHeight === undefined)
    return undefined;
  return upscaleBilinear(bytesOf(model), modelWidth, modelHeight, {
    width: golden.width,
    height: golden.height,
  });
};

const printOf = (golden: Golden) => {
  const marks = golden.domMarks as NonNullable<InkMapHeader['marks']>;
  const inkMap: InkMapHeader = {
    regions: golden.regions as InkMapHeader['regions'],
    images: golden.images as InkMapHeader['images'],
    origin: [golden.origin[0], golden.origin[1]],
    ...(marks.length > 0 ? { marks } : {}),
    ...(golden.marksClipped ? { marksClipped: true as const } : {}),
  };
  const ranks = goldens.tiles[String(golden.cell) as keyof typeof goldens.tiles]?.ranks;
  return separateCpu({
    page: bytesOf(golden.page),
    width: golden.width,
    height: golden.height,
    inks: {
      paper: rgb(golden.palette.paper),
      ink: rgb(golden.palette.ink),
      spots: golden.palette.spots.map(rgb),
    },
    inkMap,
    tile: ranks ? tileOf(ranks, golden.cell) : null,
    cell: golden.cell,
    keepLuma: golden.keepLuma,
    generated: generatedOf(golden),
  });
};

const differing = (a: ArrayLike<number>, b: ArrayLike<number>) =>
  Array.from(a).filter((value, index) => value !== b[index]).length;

describe('separateCpu against the service', () => {
  it.each(goldens.cases.map((golden) => [golden.name, golden] as const))(
    '%s: masks exact, RGB within one byte',
    (_, golden) => {
      const planes = printOf(golden);
      expect(differing(planes.drum, bytesOf(golden.drum))).toBe(0);
      expect(differing(planes.photo, bytesOf(golden.photo))).toBe(0);
      expect(differing(planes.core, bytesOf(golden.core))).toBe(0);
      expect(differing(planes.clear, bytesOf(golden.clear))).toBe(0);
      expect(differing(planes.screened, float32Of(golden.screened))).toBe(0);
      const expected = bytesOf(golden.rgb);
      const worst = Math.max(
        ...Array.from(planes.rgb, (value, index) => Math.abs(value - expected[index]))
      );
      expect(worst).toBeLessThanOrEqual(1);
    }
  );
});

describe('clearOf', () => {
  const tile = tileOf(goldens.tiles['6'].ranks, 6) ?? new Float32Array(144);
  const screen = { tile, cell: 6, reach: 17 };

  it('moves its dots with the page, whatever the scroll', () => {
    const width = 20;
    const height = 30;
    // What the knockout reads lies inside every shifted frame: rows 13 to 30.
    const page = new Uint8Array(width * 60);
    page[22 * width + 10] = 1;
    const dom = new Uint8Array(width * 60);
    dom.fill(1, 20 * width + 2, 20 * width + 15);
    for (const guard of [1, 6]) {
      const whole = clearOf(page, dom, width, 60, screen, [0, 0], guard).clear;
      for (const shift of [1, 5, 7, 13]) {
        const rows = [shift * width, (shift + height) * width] as const;
        const moved = clearOf(
          page.subarray(...rows),
          dom.subarray(...rows),
          width,
          height,
          screen,
          [0, shift],
          guard
        ).clear;
        expect(differing(moved, whole.subarray(...rows))).toBe(0);
      }
    }
  });

  it('cuts whole dots only', () => {
    const width = 40;
    const height = 40;
    const ink = new Uint8Array(width * height);
    ink[9 * width + 15] = 1; // two pixels off a dot's centre: tile (20, 18)
    const { core, clear } = clearOf(
      ink,
      new Uint8Array(width * height),
      width,
      height,
      screen,
      [5, 9],
      1
    );
    const byDot = new Map<string, Set<number>>();
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const rank = Math.floor(tile[((y + 9) % 12) * 12 + ((x + 5) % 12)] * 144);
        if (rank >= screen.reach || core[y * width + x]) continue;
        const key = screenDot(x + 5, y + 9, 6).join(',');
        byDot.set(key, (byDot.get(key) ?? new Set()).add(clear[y * width + x]));
      }
    }
    for (const values of byDot.values()) expect(values.size).toBe(1);
    expect(Array.from(byDot.values()).some((values) => values.has(0))).toBe(true);
  });

  it('grows the ink by a square, nothing outside the frame', () => {
    const mask = new Uint8Array(25);
    mask[0] = 1;
    expect(Array.from(grown(mask, 5, 5, 1)).filter(Boolean)).toHaveLength(4);
    expect(Array.from(grown(mask, 5, 5, 6)).every(Boolean)).toBe(true);
  });

  it('prints everywhere when there is no screen', () => {
    const none = { tile: null, cell: 0, reach: 0 };
    const { clear } = clearOf(new Uint8Array([1, 0]), new Uint8Array(2), 2, 1, none, [0, 0], 1);
    expect(Array.from(clear)).toEqual([1, 1]);
  });
});
