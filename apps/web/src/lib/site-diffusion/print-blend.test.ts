import { describe, expect, it } from 'vitest';
import goldens from './__fixtures__/print-goldens.json';
import { bytesOf, float32Of } from './__fixtures__/decode';
import { blendCpu, CONTRAST_PARTNERS, reachOf, type Rgb } from './print-blend';
import {
  ENCODE_EDGES,
  encodeLinear,
  RGB_TO_XYZ,
  SRGB_LINEAR,
  TO_WHITE,
  WHITE,
  XYZ_TO_RGB,
} from './print-lab';

const differing = (a: ArrayLike<number>, b: ArrayLike<number>) =>
  Array.from(a).filter((value, index) => value !== b[index]).length;

type Blend = (typeof goldens.blends)[number];

const printOf = (golden: Blend) =>
  blendCpu({
    page: bytesOf(golden.page),
    width: golden.width,
    height: golden.height,
    model: bytesOf(golden.model),
    modelWidth: golden.modelWidth,
    modelHeight: golden.modelHeight,
    paper: golden.paper ? (golden.paper as unknown as Rgb) : null,
    keepLuma: golden.keepLuma,
    keepChroma: golden.keepChroma,
    chromaHeadroom: golden.chromaHeadroom,
  });

describe('the blend contract (print contract 3)', () => {
  it('holds the service’s Lab constants, encode edges and contrast partners', () => {
    expect(differing(RGB_TO_XYZ.flat(), float32Of(goldens.lab.rgbToXyz))).toBe(0);
    expect(differing(XYZ_TO_RGB.flat(), float32Of(goldens.lab.xyzToRgb))).toBe(0);
    expect(differing(WHITE, float32Of(goldens.lab.white))).toBe(0);
    expect(differing(TO_WHITE, float32Of(goldens.lab.toWhite))).toBe(0);
    expect(differing(ENCODE_EDGES, float32Of(goldens.encodeEdges))).toBe(0);
    expect(Array.from(CONTRAST_PARTNERS)).toEqual(goldens.contrastPartners);
  });

  it('encodes every byte of the linear table back to itself', () => {
    expect(Array.from(SRGB_LINEAR, encodeLinear)).toEqual(Array.from({ length: 256 }, (_, b) => b));
  });

  it('reaches half a model pixel for the core and one whole one for the feather', () => {
    expect(reachOf({ width: 1600, height: 900 }, { width: 256, height: 144 })).toEqual({
      rx: 4,
      ry: 4,
      fx: 7,
      fy: 7,
    });
  });
});

describe('blendCpu against the service', () => {
  it.each(goldens.blends.map((golden) => [golden.name, golden] as const))(
    '%s: masks and weights exact, RGB within one byte',
    (_, golden) => {
      const planes = printOf(golden);
      expect(differing(planes.generated, bytesOf(golden.generated))).toBe(0);
      expect(differing(planes.marks, bytesOf(golden.marks))).toBe(0);
      expect(differing(planes.core, bytesOf(golden.core))).toBe(0);
      expect(differing(planes.weight, float32Of(golden.weight))).toBe(0);
      const expected = bytesOf(golden.rgb);
      const worst = Math.max(
        ...Array.from(planes.rgb, (value, index) => Math.abs(value - expected[index]))
      );
      expect(worst).toBeLessThanOrEqual(1);
      // The core is the page, byte for byte.
      const page = bytesOf(golden.page);
      planes.core.forEach((inCore, i) => {
        if (inCore) expect(planes.rgb.subarray(i * 3, i * 3 + 3)).toEqual(page.subarray(i * 3, i * 3 + 3));
      });
    }
  );

  it('matches the service’s RGB exactly on every case', () => {
    const off = goldens.blends.map((golden) => differing(printOf(golden).rgb, bytesOf(golden.rgb)));
    expect(off).toEqual(goldens.blends.map(() => 0));
  });
});
