import { describe, expect, it } from 'vitest';
import { press } from '@sync/design-tokens/press';
import {
  DRUM_INK,
  DRUM_SPOT,
  cellsOf,
  coverCrop,
  coverageOf,
  dotRadius,
  hash01,
  isSpot,
  rgbOfCss,
  type RisoInks,
} from './riso-cells';

const hex = (value: string) => {
  const rgb = rgbOfCss(value);
  if (!rgb) throw new Error(`unreadable ${value}`);
  return rgb;
};

const INKS: RisoInks = {
  paper: hex(press.colors['paper-box']),
  ink: hex(press.colors.ink),
  spot: hex(press.colors.red),
};

describe('isSpot', () => {
  it('sends the spot itself to the spot drum', () => {
    expect(isSpot(INKS.spot, INKS)).toBe(true);
  });

  it('sends neutrals to ink', () => {
    expect(isSpot([128, 128, 128], INKS)).toBe(false);
    expect(isSpot(INKS.ink, INKS)).toBe(false);
  });

  it('sends a near-black red to ink, as line work inside a red field', () => {
    expect(isSpot([40, 6, 4], INKS)).toBe(false);
  });

  it('sends a cool colour to ink', () => {
    expect(isSpot([30, 80, 220], INKS)).toBe(false);
  });
});

describe('coverageOf', () => {
  it('is nought on paper and whole at the drum colour', () => {
    expect(coverageOf(INKS.paper, INKS.ink, INKS.paper)).toBe(0);
    expect(coverageOf(INKS.ink, INKS.ink, INKS.paper)).toBeCloseTo(1, 5);
    expect(coverageOf(INKS.spot, INKS.spot, INKS.paper)).toBeCloseTo(1, 5);
  });

  it('rises as the sample darkens', () => {
    const light = coverageOf([200, 200, 200], INKS.ink, INKS.paper);
    const dark = coverageOf([90, 90, 90], INKS.ink, INKS.paper);
    expect(dark).toBeGreaterThan(light);
  });
});

describe('cellsOf', () => {
  it('reads one sample per cell, drum and coverage', () => {
    const rgba = Uint8ClampedArray.from([
      ...INKS.paper, 255,
      ...INKS.ink, 255,
      ...INKS.spot, 255,
      ...INKS.ink, 0,
    ]);
    const cells = cellsOf(rgba, 2, 2, INKS);
    expect(Array.from(cells.drum)).toEqual([DRUM_INK, DRUM_INK, DRUM_SPOT, DRUM_INK]);
    expect(cells.coverage[0]).toBe(0);
    expect(cells.coverage[1]).toBeCloseTo(1, 5);
    // a transparent pixel is paper
    expect(cells.coverage[3]).toBe(0);
  });
});

describe('dotRadius', () => {
  it('gives a disc whose area is the inked share of the cell', () => {
    const cell = 10;
    const r = dotRadius(0.5, cell);
    expect((Math.PI * r * r) / (cell * cell)).toBeCloseTo(0.5, 6);
    expect(dotRadius(0, cell)).toBe(0);
    expect(dotRadius(2, cell)).toBe(dotRadius(1, cell));
  });
});

describe('coverCrop', () => {
  it('crops the long side and keeps the aspect of the box', () => {
    const crop = coverCrop(1600, 900, 400, 800);
    expect(crop.sh).toBe(900);
    expect(crop.sw / crop.sh).toBeCloseTo(400 / 800, 6);
    expect(crop.sx).toBeCloseTo((1600 - crop.sw) / 2, 6);
  });
});

describe('hash01', () => {
  it('is stable and in range', () => {
    const values = Array.from({ length: 512 }, (_, i) => hash01(i));
    expect(values.every((v) => v >= 0 && v < 1)).toBe(true);
    expect(hash01(7)).toBe(hash01(7));
    expect(new Set(values).size).toBe(values.length);
  });
});

describe('rgbOfCss', () => {
  it('reads hex and computed rgb()', () => {
    expect(rgbOfCss('#E0301E')).toEqual([224, 48, 30]);
    expect(rgbOfCss('rgb(25, 24, 22)')).toEqual([25, 24, 22]);
    expect(rgbOfCss('rgba(25 24 22 / 0.5)')).toEqual([25, 24, 22]);
    expect(rgbOfCss('transparent')).toBeNull();
  });
});
