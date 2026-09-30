import { describe, expect, it } from 'vitest';
import { lightnessOf } from './lab';
import { nearerInk, offInkTone, printOnInk, spanOf, type Rgb } from './separate';

const PAPER: Rgb = [253, 253, 252];
const INK: Rgb = [25, 24, 22];
const RED: Rgb = [224, 48, 30];

describe('the span a drum covers', () => {
  it("is the service's on a light paper, held a unit from nought", () => {
    expect(spanOf(250, 20)).toBe(230);
    expect(spanOf(20, 19.5)).toBe(1);
  });
  it('is signed on a dark paper, so a light ink prints the same way', () => {
    expect(spanOf(20, 250)).toBe(-230);
    expect(spanOf(20, 20.5)).toBe(-1);
  });
});

describe('the midpoint rule', () => {
  it('sends dark line work on a spot to the ink on a light paper', () => {
    const ink = lightnessOf(...INK);
    const red = lightnessOf(...RED);
    expect(nearerInk(ink + 1, red, ink)).toBe(true);
    expect(nearerInk(red - 1, red, ink)).toBe(false);
  });
  it('sends light line work to the ink where the ink is the lighter drum', () => {
    expect(nearerInk(240, 60, 250)).toBe(true);
    expect(nearerInk(70, 60, 250)).toBe(false);
  });
});

describe('the most tone off ink', () => {
  it("is the service's formula on a light paper", () => {
    const paper = lightnessOf(...PAPER);
    const ink = lightnessOf(...INK);
    const first = 0.5 / 12 ** 2;
    expect(offInkTone(0.9, paper, ink, 6)).toBeCloseTo(
      0.9 * first + (0.1 * paper) / (paper - ink),
      12
    );
  });
});

describe('a frame printed on its own ink', () => {
  const frame = (pixels: readonly Rgb[], marks: readonly number[], drum: readonly number[]) => {
    const rgba = new Uint8ClampedArray(pixels.flatMap(([r, g, b]) => [r, g, b, 255]));
    printOnInk({
      rgba,
      width: pixels.length,
      height: 1,
      inks: { paper: PAPER, ink: INK, spots: [RED] },
      drum: Uint8Array.from(drum),
      marks: Uint8Array.from(marks),
      origin: [0, 0],
      tile: null,
      cell: 0,
      keepLuma: 1,
    });
    return [...rgba];
  };

  it('prints the paper exactly off the ink, whatever the model painted there', () => {
    const printed = frame(
      [
        [200, 190, 180],
        [120, 120, 120],
      ],
      [0, 0],
      [0, 0]
    );
    expect(printed).toEqual([...PAPER, 255, ...PAPER, 255]);
  });

  it("prints the model's letter on the ink in its drum, at its own coverage", () => {
    const [r, g, b] = frame([INK, [40, 40, 40]], [1, 1], [0, 0]);
    expect([r, g, b]).toEqual([...INK]);
    const red = frame([RED], [1], [1]);
    expect(red.slice(0, 3)).toEqual([...RED]);
  });
});
