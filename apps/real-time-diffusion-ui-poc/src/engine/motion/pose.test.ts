import { press } from '@sync/design-tokens';
import { describe, expect, it } from 'vitest';
import { rgbOfHex, type Rgb } from './mix';
import { faded, IDENTITY, mapped, paletteMap, type Palette } from './palette';
import { motionSheet, type Declared, type Resolve } from './sheet';

const colour = (name: keyof typeof press.colors): Rgb => rgbOfHex(press.colors[name])!;
const PAPER = colour('paper');
const INK = colour('ink');
const RED = colour('red');
const REST: Palette = { back: PAPER, fore: INK, accent: RED };
const HOVER: Palette = { back: INK, fore: PAPER, accent: PAPER };

const close = (a: Rgb, b: Rgb) => {
  a.forEach((v, i) => {
    expect(v).toBeCloseTo(b[i] ?? 0, 6);
  });
};

describe('the palette map', () => {
  it('takes each painted colour to its posed one, and a mix to the same mix', () => {
    const map = paletteMap(REST, HOVER);
    close(mapped(map, PAPER), INK);
    close(mapped(map, INK), PAPER);
    close(mapped(map, RED), PAPER);
    // A glyph's edge, half ink on paper, lands half paper on ink.
    const edge: Rgb = [(PAPER[0] + INK[0]) / 2, (PAPER[1] + INK[1]) / 2, (PAPER[2] + INK[2]) / 2];
    close(mapped(map, edge), edge);
  });

  it('is the identity between the same palettes, and leaves what they do not span alone', () => {
    const same = paletteMap(REST, REST);
    same.m.forEach((v, i) => {
      expect(v).toBeCloseTo(IDENTITY.m[i] ?? 0, 9);
    });
    same.b.forEach((v) => {
      expect(v).toBeCloseTo(0, 9);
    });
    // The paper's grain: the direction neither ink spans rides through the red link's map unchanged.
    const link = paletteMap(REST, { ...REST, fore: RED });
    close(mapped(link, INK), RED);
    close(mapped(link, PAPER), PAPER);
    const s1 = INK.map((v, i) => v - (PAPER[i] ?? 0));
    const s2 = RED.map((v, i) => v - (PAPER[i] ?? 0));
    const across = [0, 1, 2].map(
      (i) =>
        (s1[(i + 1) % 3] ?? 0) * (s2[(i + 2) % 3] ?? 0) -
        (s1[(i + 2) % 3] ?? 0) * (s2[(i + 1) % 3] ?? 0)
    );
    const length = Math.hypot(...across);
    const grain = PAPER.map((v, i) => v + (3 * (across[i] ?? 0)) / length) as unknown as Rgb;
    close(
      mapped(paletteMap(REST, HOVER), grain),
      INK.map((v, i) => v + (grain[i] ?? 0) - (PAPER[i] ?? 0)) as unknown as Rgb
    );
  });

  it('fades toward a paper', () => {
    const half = faded(IDENTITY, 0.6, PAPER);
    const out = mapped(half, INK);
    close(out, [0, 1, 2].map((i) => 0.6 * (INK[i] ?? 0) + 0.4 * (PAPER[i] ?? 0)) as unknown as Rgb);
  });
});

describe('the motion sheet', () => {
  const resolve: Resolve = {
    ink: (ink) => colour(ink === 'red' ? 'red' : 'ink'),
    rule: (kind) => press.rules[kind],
  };
  const answer: Declared = {
    states: { hover: { fill: { ink: 'ink' } } },
    press: { fill: { ink: 'red' }, move: { rule: 'rule' } },
    palette: REST,
    knockout: PAPER,
  };

  it("derives an answer's hover and press from its rows: the fill, the red and the rule", () => {
    const sheet = motionSheet(answer, resolve);
    expect(sheet.hover).toMatchObject({ back: INK, fore: PAPER, accent: PAPER, y: 0 });
    expect(sheet.focus).toEqual(sheet.hover);
    expect(sheet.press).toMatchObject({ back: RED, fore: PAPER, y: press.rules.rule, scale: 1 });
  });

  it('prints a link in its ink, poses no underline, and presses a chip by its scale', () => {
    const link = motionSheet(
      { ...answer, states: { hover: { ink: 'red' } }, press: null },
      resolve
    );
    expect(link.hover).toMatchObject({ back: PAPER, fore: RED, accent: RED });
    expect(link.press).toBeNull();
    const underline = motionSheet(
      {
        ...answer,
        states: { hover: { underline: { weight: 2 } } },
        press: { move: { scale: 0.96 } },
      },
      resolve
    );
    expect(underline.hover).toBeNull();
    expect(underline.press).toMatchObject({ back: PAPER, fore: INK, scale: 0.96, y: 0 });
  });
});
