import { describe, expect, it } from 'vitest';
import { plateSize, toGuideInk } from './pictures';

describe('the picture plates', () => {
  it('turns a pixel into the guide ink: red and blue full, green the 601 luma, opaque', () => {
    const pixels = new Uint8ClampedArray([255, 0, 0, 255, 0, 255, 0, 128, 10, 20, 30, 0]);
    toGuideInk(pixels);
    expect([...pixels]).toEqual([255, 76, 255, 255, 255, 150, 255, 255, 255, 18, 255, 255]);
  });

  it('sizes a plate to the widest it prints, never up, its aspect kept', () => {
    expect(plateSize({ width: 1200, height: 896 }, 640)).toEqual({ width: 640, height: 478 });
    expect(plateSize({ width: 300, height: 200 }, 640)).toEqual({ width: 300, height: 200 });
  });
});
