import { describe, expect, it } from 'vitest';
import {
  groundInstances,
  inkInstances,
  markInstances,
  rasteriseGrounds,
  rasteriseInk,
  rasteriseMarks,
} from './ink-raster';

describe('rasteriseInk', () => {
  it('paints regions in order, later over earlier, clipped to the frame', () => {
    const { drum, photo } = rasteriseInk(
      {
        regions: [
          [1, 0, 0, 4, 2],
          [2, 2, 0, 9, 1],
        ],
        images: [[-1, 1, 2, 5]],
      },
      4,
      2
    );
    expect(Array.from(drum)).toEqual([1, 1, 2, 2, 1, 1, 1, 1]);
    expect(Array.from(photo)).toEqual([0, 0, 0, 0, 1, 0, 0, 0]);
  });

  it('hands the GPU the same boxes, in the same order', () => {
    const { regions, images } = inkInstances({
      regions: [[3, 1, 2, 3, 4]],
      images: [[5, 6, 7, 8]],
    });
    expect(Array.from(regions)).toEqual([1, 2, 3, 4, 3]);
    expect(Array.from(images)).toEqual([5, 6, 7, 8, 1]);
  });
});

describe('rasteriseMarks', () => {
  it('sets marks and clears under occluders, in paint order, as the service does', () => {
    const plane = rasteriseMarks(
      [
        [1, 0, 0, 8, 4],
        [0, 2, 0, 4, 4],
        [1, 3, 1, 1, 1],
        [1, 6, -2, 9, 3],
      ],
      8,
      4
    );
    const at = (x: number, y: number) => plane[y * 8 + x];
    expect([at(0, 0), at(1, 3), at(2, 0), at(5, 3)]).toEqual([1, 1, 0, 0]);
    expect([at(3, 1), at(7, 0), at(3, 2)]).toEqual([1, 1, 0]);
  });

  it('hands the GPU full-scale values: a mark writes 1 into an R8 plane', () => {
    expect(
      Array.from(
        markInstances([
          [1, 1, 2, 3, 4],
          [0, 5, 6, 7, 8],
        ])
      )
    ).toEqual([1, 2, 3, 4, 255, 5, 6, 7, 8, 0]);
  });
});

describe('rasteriseGrounds (phase G)', () => {
  it('paints grounds in order over the root, clipped, and hands the GPU the same boxes', () => {
    const grounds: [number, number, number, number, number][] = [
      [1, 0, 0, 3, 2],
      [255, 2, 1, 9, 1],
    ];
    expect(Array.from(rasteriseGrounds(grounds, 4, 2))).toEqual([1, 1, 1, 0, 1, 1, 255, 255]);
    expect(Array.from(groundInstances(grounds))).toEqual([0, 0, 3, 2, 1, 2, 1, 9, 1, 255]);
  });
});
