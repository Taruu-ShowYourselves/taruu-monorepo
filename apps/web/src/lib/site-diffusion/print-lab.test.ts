import { describe, expect, it } from 'vitest';
import goldens from './__fixtures__/print-goldens.json';
import { float32Of } from './__fixtures__/decode';
import { SRGB_LINEAR, lightnessOf } from './print-lab';

describe('print lightness', () => {
  it('uses the service’s sRGB → linear table', () => {
    const expected = float32Of(goldens.linear);
    const off = Array.from(SRGB_LINEAR).filter((value, byte) => value !== expected[byte]);
    expect(off).toEqual([]);
  });

  it('gives every grey the service’s lightness', () => {
    const expected = float32Of(goldens.greyLightness);
    const worst = Math.max(
      ...Array.from({ length: 256 }, (_, byte) =>
        Math.abs(lightnessOf(byte, byte, byte) - expected[byte])
      )
    );
    expect(worst).toBeLessThan(1e-3);
  });
});
