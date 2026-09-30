import { describe, expect, it } from 'vitest';
import { screenOf, separateTermsOf } from './screen';

const catalogue = (print: unknown) => ({ styles: [{ id: 'riso', print }] });

describe("a separation's terms", () => {
  it('reads a row without a kind as a separation', () => {
    expect(separateTermsOf({ keepLuma: 0.9, cell: 1, ranks: [0, 1, 2, 3] })).toEqual({
      kind: 'separate',
      cell: 1,
      keepLuma: 0.9,
      ranks: [0, 1, 2, 3],
    });
  });
  it('refuses a blend, a share past one and a fractional cell', () => {
    expect(separateTermsOf({ kind: 'blend', keepLuma: 0.5, cell: 1, ranks: [] })).toBeUndefined();
    expect(separateTermsOf({ keepLuma: 1.5, cell: 1, ranks: [] })).toBeUndefined();
    expect(separateTermsOf({ keepLuma: 0.9, cell: 1.5, ranks: [] })).toBeUndefined();
  });
});

describe('a screen from the catalogue', () => {
  it('gives the tile and the live texture terms of the named row', () => {
    const screen = screenOf(
      catalogue({ keepLuma: 0.9, cell: 1, ranks: [3, 0, 2, 1], contract: 6, textureWidth: 256 }),
      'riso'
    );
    expect(screen?.cell).toBe(1);
    expect([...(screen?.tile ?? [])]).toEqual([3.5 / 4, 0.5 / 4, 2.5 / 4, 1.5 / 4]);
    expect(screen?.texture).toEqual({ contract: 6, width: 256 });
  });
  it('is none for another id, a malformed body or ranks that are not a permutation', () => {
    const body = catalogue({ keepLuma: 0.9, cell: 1, ranks: [0, 0, 1, 2] });
    expect(screenOf(body, 'riso')).toBeNull();
    expect(screenOf(catalogue({ keepLuma: 0.9, cell: 1, ranks: [0, 1, 2, 3] }), 'press')).toBeNull();
    expect(screenOf(null, 'riso')).toBeNull();
  });
  it('has no live texture when the row names no contract', () => {
    const screen = screenOf(catalogue({ keepLuma: 0.9, cell: 1, ranks: [0, 1, 2, 3] }), 'riso');
    expect(screen?.texture).toBeNull();
  });
});
