import { describe, expect, it } from 'vitest';
import goldens from './__fixtures__/print-goldens.json';
import { bytesOf } from './__fixtures__/decode';
import {
  edgeMarksOf,
  footprintPlaneOf,
  frameTonesOf,
  groundTonesOf,
  interiorOf,
  keyedOf,
  measureTones,
  nearestAxis,
  nearestOf,
  tonesOf,
  type KeyedTones,
} from './ground-tones';
import type { GroundBox } from './ink-map';
import { ROOT_GROUND } from './ink-scan';
import { GROUND_NONE, marksOf, type Rgb } from './print-blend';

const golden = goldens.measures[0];
const page = { rgb: bytesOf(golden.page), width: golden.width, height: golden.height };
const plane = bytesOf(golden.plane);
const material = {
  rgb: bytesOf(golden.material),
  width: golden.materialWidth,
  height: golden.materialHeight,
};
const byGround = (tones: Record<string, number[]>) =>
  new Map(Object.entries(tones).map(([ground, tone]) => [Number(ground), tone]));

describe('measuring a ground’s tones (phase G)', () => {
  it('reads the source pixel under each target pixel’s centre', () => {
    expect(Array.from(nearestAxis(4, 2))).toEqual([1, 3]);
    expect(Array.from(nearestAxis(3, 8))).toEqual([0, 0, 0, 1, 1, 2, 2, 2]);
    const values = Uint8Array.from({ length: 12 }, (_, i) => i);
    expect(Array.from(nearestOf(values, 4, 3, 1, { width: 2, height: 3 }))).toEqual([
      1, 3, 5, 7, 9, 11,
    ]);
  });

  it('gives a grid pixel a ground only where its whole footprint is that ground', () => {
    goldens.footprints.forEach((footprint) => {
      const plane = footprintPlaneOf(
        { width: footprint.frameWidth, height: footprint.frameHeight },
        { width: footprint.width, height: footprint.height },
        footprint.grounds as GroundBox[]
      );
      expect(Array.from(plane)).toEqual(Array.from(bytesOf(footprint.plane)));
    });
    // A foreign ground a column in every pixel, which nearest sampling misses, mixes them all.
    const columns: GroundBox[] = [
      [1, 0, 0, 16, 8],
      ...[1, 5, 9, 13].map((x): GroundBox => [2, x, 0, 1, 8]),
    ];
    const mixed = footprintPlaneOf({ width: 16, height: 8 }, { width: 4, height: 2 }, columns);
    expect(Array.from(mixed)).toEqual(Array(8).fill(GROUND_NONE));
  });

  it('finds the edge marks the contract’s pixel test finds without a paper', () => {
    expect(Array.from(edgeMarksOf(page.rgb, page.width, page.height))).toEqual(
      Array.from(marksOf(page.rgb, page.width, page.height, null))
    );
  });

  it('keeps only pixels whose neighbourhood is their own ground', () => {
    const small = Uint8Array.from([1, 1, 1, 1, 1, 1, 2, 2, 1, 1, 2, 2]);
    expect(Array.from(interiorOf(small, 4, 3))).toEqual([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1]);
  });

  it('takes each ground’s lower median off the excluded pixels, and none for no ground', () => {
    const rgb = Uint8Array.from([10, 20, 30, 12, 22, 32, 14, 24, 34, 200, 100, 50, 9, 9, 9]);
    const grounds = Uint8Array.from([1, 1, 1, 2, GROUND_NONE]);
    const tones = groundTonesOf(rgb, grounds, Uint8Array.from([0, 0, 1, 0, 0]));
    expect(Object.fromEntries(tones)).toEqual({ 1: [10, 20, 30], 2: [200, 100, 50] });
  });

  it('measures the service’s tones on a frame, its plane and a material of another size', () => {
    expect(
      Array.from(
        footprintPlaneOf(
          { width: golden.frameWidth, height: golden.frameHeight },
          { width: golden.width, height: golden.height },
          golden.grounds as GroundBox[]
        )
      )
    ).toEqual(Array.from(plane));
    const measured = measureTones(page, plane, material);
    expect(measured.page).toEqual(byGround(golden.pageTones));
    expect(measured.material).toEqual(byGround(golden.materialTones));
    expect(measured.wholePage).toEqual(golden.wholePage);
    expect(measured.wholeMaterial).toEqual(golden.wholeMaterial);
    const resolved = tonesOf(measured, Object.keys(golden.resolved).map(Number));
    Object.entries(golden.resolved).forEach(([ground, [tone, over]]) =>
      expect(resolved.get(Number(ground))).toEqual({ page: tone, material: over })
    );
  });
});

describe('a display frame’s ground tones (phase G)', () => {
  const keys = [ROOT_GROUND, 'card', 'band'];
  const layer: KeyedTones = {
    page: new Map<string, Rgb>([[ROOT_GROUND, [251, 251, 250]]]),
    material: new Map<string, Rgb>([
      [ROOT_GROUND, [150, 160, 140]],
      ['card', [120, 130, 110]],
    ]),
    wholePage: [250, 250, 249],
    wholeMaterial: [150, 160, 141],
  };

  it('keys a measurement by its frame’s grounds, the root always', () => {
    const keyed = keyedOf(
      {
        page: new Map<number, Rgb>([[1, [238, 236, 228]]]),
        material: new Map<number, Rgb>([[1, [120, 130, 110]]]),
        wholePage: [250, 250, 249],
        wholeMaterial: [150, 160, 141],
      },
      keys
    );
    expect(keyed.page.get('card')).toEqual([238, 236, 228]);
    expect(keyed.page.get(ROOT_GROUND)).toEqual([250, 250, 249]);
    expect(keyed.material.get('card')).toEqual([120, 130, 110]);
  });

  it('reads each ground’s own tones, a layer’s shift where it measured none, the root for a new key', () => {
    const page = new Map<string, Rgb>([
      [ROOT_GROUND, [251, 251, 250]],
      ['card', [238, 236, 228]],
      ['band', [30, 34, 44]],
    ]);
    const tones = frameTonesOf([...keys, 'new'], page, [layer, null]);
    expect(tones.page.get(1)).toEqual([238, 236, 228]);
    expect(tones.page.get(3)).toEqual([251, 251, 250]);
    const materials = tones.materials[0];
    expect(materials?.get(1)).toEqual([120, 130, 110]);
    // The band: its page tone shifted by the layer's whole frames, (-100, -90, -108).
    expect(materials?.get(2)).toEqual([0, 0, 0]);
    expect(materials?.get(3)).toEqual([150, 160, 140]);
    expect(tones.materials[1]).toBeNull();
  });

  it('reads nothing before any measurement', () => {
    const tones = frameTonesOf(keys, new Map(), [null, null]);
    expect(tones.page.size).toBe(0);
  });
});
