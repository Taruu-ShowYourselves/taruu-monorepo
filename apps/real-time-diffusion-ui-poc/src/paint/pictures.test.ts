import { describe, expect, it } from 'vitest';
import { coverCrop } from './pictures';

describe('a picture plate', () => {
  it('crops the source to cover the box at its aspect, centred, as object-fit: cover does', () => {
    // A wide box on a squarer source: the full width, a band of the height.
    expect(coverCrop({ width: 1200, height: 896 }, { width: 600, height: 150 })).toEqual({
      sx: 0,
      sy: 298,
      sw: 1200,
      sh: 300,
    });
    // A tall box: the full height, a slice of the width.
    expect(coverCrop({ width: 1200, height: 896 }, { width: 100, height: 448 })).toEqual({
      sx: 500,
      sy: 0,
      sw: 200,
      sh: 896,
    });
  });
});
