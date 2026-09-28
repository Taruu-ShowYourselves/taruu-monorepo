import { describe, expect, it } from 'vitest';
import goldens from './__fixtures__/print-goldens.json';
import { bytesOf, float32Of } from './__fixtures__/decode';
import type { MarkBox } from './ink-map';
import { rasteriseMarks } from './ink-raster';
import { warpOf } from './model-warp';
import {
  blendCpu,
  blendLayersCpu,
  CONTRAST_PARTNERS,
  reachOf,
  type PlacedLayer,
  type Rgb,
} from './print-blend';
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

const domOf = (golden: Blend) =>
  'domMarks' in golden
    ? rasteriseMarks(golden.domMarks as MarkBox[], golden.width, golden.height)
    : null;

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
    domMarks: domOf(golden),
  });

/** A golden's page and model as the device prints them: the frame covers `visible`. */
const layeredOf = (
  golden: Blend,
  visible: { x: number; y: number; width: number; height: number },
  place: (layer: 'current' | 'previous') => { scrollY: number } | null,
  mix = 1
) => {
  const size = { width: golden.modelWidth, height: golden.modelHeight };
  const layer = (which: 'current' | 'previous'): PlacedLayer | null => {
    const placed = place(which);
    if (!placed) return null;
    const warp = warpOf(
      { visible, scroll: { x: 0, y: 0 }, anchors: [] },
      { scroll: { x: 0, y: placed.scrollY }, anchors: [] },
      size
    );
    return warp ? { model: { rgb: bytesOf(golden.model), size }, warp } : null;
  };
  return blendLayersCpu({
    page: bytesOf(golden.page),
    width: golden.width,
    height: golden.height,
    paper: golden.paper ? (golden.paper as unknown as Rgb) : null,
    keepLuma: golden.keepLuma,
    keepChroma: golden.keepChroma,
    chromaHeadroom: golden.chromaHeadroom,
    domMarks: domOf(golden),
    visible,
    current: layer('current'),
    previous: layer('previous'),
    mix,
  });
};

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

describe('blendLayersCpu (phase D)', () => {
  const still = () => ({ scrollY: 0 });

  it.each(goldens.blends.map((golden) => [golden.name, golden] as const))(
    '%s: an identity warp prints phase C exactly - keep is the core',
    (_, golden) => {
      const visible = {
        x: 0,
        y: 0,
        width: golden.width,
        height: golden.height,
      };
      const layered = layeredOf(golden, visible, (which) => (which === 'current' ? still() : null));
      expect(differing(layered.rgb, bytesOf(golden.rgb))).toBe(0);
      expect(differing(layered.keep[0], bytesOf(golden.core))).toBe(0);
    }
  );

  const golden = goldens.blends.find((entry) => entry.name === 'blend-press') as Blend;
  const visible = { x: 0, y: 0, width: golden.width, height: golden.height };
  const reach = reachOf(golden, {
    width: golden.modelWidth,
    height: golden.modelHeight,
  });
  const page = bytesOf(golden.page);
  const row = golden.width >> 1;
  // Scrolled down 12 px since the texture's frame: its last 12 rows show nothing.
  const scrolled = layeredOf(golden, visible, (which) =>
    which === 'current' ? { scrollY: 12 } : null
  );
  const edge = golden.height - 12;

  it('prints the page where no layer maps, and keeps the feather beside it', () => {
    for (let y = edge; y < golden.height; y += 1) {
      const i = y * golden.width + row;
      expect(scrolled.unmapped[0][i]).toBe(1);
      expect(Array.from(scrolled.rgb.subarray(i * 3, i * 3 + 3))).toEqual(
        Array.from(page.subarray(i * 3, i * 3 + 3))
      );
    }
    for (let y = edge - reach.fy; y < edge; y += 1)
      expect(scrolled.keep[0][y * golden.width + row]).toBe(1);
  });

  it('switches a layer on and off with the crossfade, never jumping at its ends', () => {
    const current = (which: 'current' | 'previous') =>
      which === 'current' ? { scrollY: 12 } : still();
    const alone = layeredOf(golden, visible, (which) =>
      which === 'current' ? { scrollY: 12 } : null
    );
    const previousAlone = layeredOf(golden, visible, (which) =>
      which === 'current' ? still() : null
    );
    expect(differing(layeredOf(golden, visible, current, 1).rgb, alone.rgb)).toBe(0);
    expect(differing(layeredOf(golden, visible, current, 0).rgb, previousAlone.rgb)).toBe(0);
  });
});
