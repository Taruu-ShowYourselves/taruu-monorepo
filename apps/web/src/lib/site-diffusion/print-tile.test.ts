import { describe, expect, it } from 'vitest';
import goldens from './__fixtures__/print-goldens.json';
import { float32Of } from './__fixtures__/decode';
import { tileOf } from './print-tile';

describe('tileOf', () => {
  it.each(Object.keys(goldens.tiles))('prints the service tile for cell %s', (cell) => {
    const { ranks, tile } = goldens.tiles[cell as keyof typeof goldens.tiles];
    expect(Array.from(tileOf(ranks, Number(cell)) ?? [])).toEqual(Array.from(float32Of(tile)));
  });

  it('refuses ranks that are not the whole tile, once each', () => {
    expect(tileOf([0, 1, 2], 1)).toBeNull();
    expect(tileOf([0, 1, 1, 3], 1)).toBeNull();
    expect(tileOf([0, 1, 2, 4], 1)).toBeNull();
    expect(tileOf([], 0)).toBeNull();
  });
});
