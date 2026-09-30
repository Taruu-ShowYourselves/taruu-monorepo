import { describe, expect, it } from 'vitest';
import { RUNTIME } from './limits';
import {
  FADE_ENTRY_LIMIT,
  FADE_SHEER_LIMIT,
  FADE_VERTEX,
  fadeGreen,
  fadeLayout,
  fadeQuads,
} from './fade-map';

describe('the fade map', () => {
  it('folds a document taller than the largest texture into columns side by side', () => {
    expect(fadeLayout(800, 800, 8, 4096)).toEqual({
      cell: 8,
      across: 100,
      total: 100,
      rows: 100,
      columns: 1,
    });
    const tall = fadeLayout(800, 8 * 5000, 8, 4096)!;
    expect(tall).toMatchObject({ across: 100, total: 5000, rows: 4096, columns: 2 });
    expect(fadeLayout(8 * 3000, 8 * 5000, 8, 4096)).toBeNull();
  });

  it('grows each rect out to whole cells and cuts it where the map folds, in order', () => {
    const layout = fadeLayout(24, 80, 8, 6)!;
    expect(layout).toMatchObject({ across: 3, total: 10, rows: 6, columns: 2 });
    // Cells 1..3 across, 4..8 down: rows 4-5 in the first column, 0-2 in the second.
    const quads = fadeQuads(
      [{ rect: { x: 9, y: 33, width: 14, height: 30 }, alpha: 0.5, entry: 3, sheer: 1 }],
      layout
    );
    expect(quads.length).toBe(2 * 6 * FADE_VERTEX);
    const corners = (piece: number) =>
      [0, 5].map((v) => [
        ...quads.slice((piece * 6 + v) * FADE_VERTEX, (piece * 6 + v) * FADE_VERTEX + 2),
      ]);
    expect(corners(0)).toEqual([
      [1, 4],
      [3, 6],
    ]);
    expect(corners(1)).toEqual([
      [4, 0],
      [6, 2],
    ]);
    expect(quads[2]).toBeCloseTo(0.5);
    expect(quads[3]).toBeCloseTo((3 + FADE_ENTRY_LIMIT) / 255);
    expect(
      fadeQuads(
        [{ rect: { x: -40, y: 0, width: 10, height: 10 }, alpha: 1, entry: 0, sheer: 0 }],
        layout
      )
    ).toHaveLength(0);
  });

  it("holds a cell's entry and its sheer in one byte, the table and the sheers within their bits", () => {
    expect(RUNTIME.present.fadeEntries).toBeLessThanOrEqual(FADE_ENTRY_LIMIT);
    expect(RUNTIME.present.sheers).toBeLessThanOrEqual(FADE_SHEER_LIMIT);
    expect(fadeGreen(FADE_ENTRY_LIMIT - 1, FADE_SHEER_LIMIT)).toBe(1);
    const green = Math.round(fadeGreen(5, 2) * 255);
    expect([green % FADE_ENTRY_LIMIT, Math.floor(green / FADE_ENTRY_LIMIT)]).toEqual([5, 2]);
  });
});
