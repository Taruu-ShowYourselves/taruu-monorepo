import { describe, expect, it } from 'vitest';
import { inkInstances, rasteriseInk } from './ink-raster';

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
