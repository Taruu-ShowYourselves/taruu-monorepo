import { describe, expect, it } from 'vitest';
import { PALETTE_TOKENS, drumOf, readPalette, toHex } from './palette';

describe('toHex', () => {
  it.each([
    ['#E0301E', '#e0301e'],
    [' #abc ', '#aabbcc'],
    ['rgb(224, 48, 30)', '#e0301e'],
    ['rgba(25 24 22 / 1)', '#191816'],
    ['transparent', null],
    ['rgba(224, 48, 30, 0.1)', null],
    ['rgb(224 48 30 / 50%)', null],
    ['rgba(224, 48, 30, 1)', '#e0301e'],
    ['', null],
  ])('%s -> %s', (value, hex) => {
    expect(toHex(value)).toBe(hex);
  });
});

describe('readPalette', () => {
  const tokens: Record<string, string> = {
    [PALETTE_TOKENS.paper]: '#F7F6F2',
    [PALETTE_TOKENS.ink]: '#191816',
    '--np-red': '#E0301E',
    '--np-red-dark': '#B0220F',
    '--np-green': '#059669',
    '--np-blue': '',
  };
  const palette = readPalette((token) => tokens[token] ?? '');

  it('reads paper, ink and every spot family that resolves', () => {
    expect(palette).toEqual({
      paper: '#f7f6f2',
      ink: '#191816',
      spots: ['#e0301e', '#059669'],
      families: [['#e0301e', '#b0220f'], ['#059669']],
    });
  });

  it('maps a page colour to its drum by exact token', () => {
    if (!palette) throw new Error('palette');
    expect(drumOf('rgb(176, 34, 15)', palette)).toBe(1);
    expect(drumOf('#059669', palette)).toBe(2);
    expect(drumOf('#e0301f', palette)).toBeNull();
    expect(drumOf('rgba(0, 0, 0, 0)', palette)).toBeNull();
  });

  it('is null without paper or ink', () => {
    expect(readPalette(() => '')).toBeNull();
  });
});
