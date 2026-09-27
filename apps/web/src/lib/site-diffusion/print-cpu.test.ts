import { describe, expect, it } from 'vitest';
import goldens from './__fixtures__/print-goldens.json';
import { bytesOf, float32Of } from './__fixtures__/decode';
import type { InkMapHeader } from './ink-map';
import { clearOf, separateCpu, type Rgb } from './print-cpu';
import { tileOf } from './print-tile';
import { upscaleBilinear } from './print-upscale';

const rgb = (colour: number[]): Rgb => [colour[0], colour[1], colour[2]];

type Golden = (typeof goldens.cases)[number];

/** Texture cases: the model's frame, enlarged by the contract's own resampling. */
const generatedOf = (golden: Golden) => {
  const { model, modelWidth, modelHeight } = golden;
  if (model === undefined || modelWidth === undefined || modelHeight === undefined) return undefined;
  return upscaleBilinear(bytesOf(model), modelWidth, modelHeight, {
    width: golden.width,
    height: golden.height,
  });
};

const printOf = (golden: Golden) => {
  const inkMap: InkMapHeader = {
    regions: golden.regions as InkMapHeader['regions'],
    images: golden.images as InkMapHeader['images'],
    origin: [golden.origin[0], golden.origin[1]],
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
  it('moves its grid with the page, whatever the scroll', () => {
    const width = 20;
    const height = 30;
    const page = new Uint8Array(width * 60);
    page[30 * width + 10] = 1;
    const whole = clearOf(page, width, 60, 6, [0, 0]);
    for (const shift of [1, 5, 7]) {
      const frame = page.subarray(shift * width, (shift + height) * width);
      const moved = clearOf(frame, width, height, 6, [0, shift]);
      expect(differing(moved, whole.subarray(shift * width, (shift + height) * width))).toBe(0);
    }
  });

  it('prints everywhere when there is no screen', () => {
    expect(Array.from(clearOf(new Uint8Array([1, 0]), 2, 1, 0, [0, 0]))).toEqual([1, 1]);
  });
});
