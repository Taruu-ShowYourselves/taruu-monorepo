import { describe, expect, it } from 'vitest';
import goldens from './__fixtures__/print-goldens.json';
import { float32Of } from './__fixtures__/decode';
import { cubeRoot, inverseRoot, ROOT_STEPS, SRGB_LINEAR, lightnessOf } from './print-lab';

const differing = (a: ArrayLike<number>, b: ArrayLike<number>) =>
  Array.from(a).filter((value, index) => value !== b[index]).length;

describe('print lightness', () => {
  it('uses the service’s sRGB → linear table', () => {
    const expected = float32Of(goldens.linear);
    const off = Array.from(SRGB_LINEAR).filter((value, byte) => value !== expected[byte]);
    expect(off).toEqual([]);
  });

  it('gives every grey the service’s lightness, bit for bit', () => {
    const expected = float32Of(goldens.greyLightness);
    const greys = Array.from({ length: 256 }, (_, byte) => lightnessOf(byte, byte, byte));
    expect(differing(greys, expected)).toBe(0);
  });
});

describe('the contract’s roots', () => {
  it('takes as many Newton steps as the service', () => {
    expect(ROOT_STEPS).toEqual({ 2: goldens.roots.steps['2'], 3: goldens.roots.steps['3'] });
  });

  it('takes every cube root and inverse square root bit for bit as the service', () => {
    const cubes = Array.from(float32Of(goldens.roots.cubeIn), cubeRoot);
    expect(differing(cubes, float32Of(goldens.roots.cube))).toBe(0);
    const inverses = Array.from(float32Of(goldens.roots.squareIn), (x) => inverseRoot(x, 2));
    expect(differing(inverses, float32Of(goldens.roots.inverseSquare))).toBe(0);
  });

  it('stays within a few float32 ulps of the true roots', () => {
    const ulps = (value: number, truth: number) => Math.abs(value - truth) / (truth * 2 ** -23);
    const cubeIn = float32Of(goldens.roots.cubeIn);
    expect(Math.max(...Array.from(cubeIn, (x) => ulps(cubeRoot(x), Math.cbrt(x))))).toBeLessThan(4);
    const squareIn = float32Of(goldens.roots.squareIn);
    expect(
      Math.max(...Array.from(squareIn, (x) => ulps(inverseRoot(x, 2), 1 / Math.sqrt(x))))
    ).toBeLessThan(4);
  });
});
