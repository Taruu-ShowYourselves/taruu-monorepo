import { describe, expect, it } from 'vitest';
import { LABEL_VERTEX, labelLayout, labelQuads, type LabelGlyph } from './label-map';

const glyph = (x: number, width: number, height: number): LabelGlyph => ({
  box: { x, y: 40, width, height },
  strokes: [
    { shape: 'circle', cx: x + 4, cy: 44, r: 3, filled: true, half: 0, group: 1, opacity: 0.9 },
    { shape: 'segment', x1: x, y1: 50, x2: x + 9, y2: 50, half: 1, group: 2, opacity: 0.3 },
  ],
});

describe('the label map', () => {
  it('packs the glyph boxes in shelves no wider than the device allows, in whole texels', () => {
    const layout = labelLayout([glyph(0, 60.2, 20), glyph(100, 50, 30), glyph(200, 70, 10)], 128)!;
    expect(layout.origins).toEqual([
      { x: 0, y: 0 },
      { x: 61, y: 0 },
      { x: 0, y: 30 },
    ]);
    expect(layout).toMatchObject({ width: 111, height: 40 });
    expect(labelLayout([glyph(0, 200, 20)], 128)).toBeNull();
  });

  it("covers each glyph's atlas region once per stroke, carrying the document point, the stroke and its terms", () => {
    const glyphs = [glyph(10, 12, 8)];
    const layout = labelLayout(glyphs, 64)!;
    const quads = labelQuads(glyphs, layout);
    expect(quads.length).toBe(2 * 6 * LABEL_VERTEX);
    const vertex = (i: number) => [...quads.slice(i * LABEL_VERTEX, (i + 1) * LABEL_VERTEX)];
    // The first stroke's far corner: its texel, its document point, a filled circle in group 1.
    expect(vertex(5).map((v) => Number(v.toFixed(2)))).toEqual([
      12, 8, 22, 48, 14, 44, 3, 0, 1, 0, 1, 0.9,
    ]);
    // The segment, half its weight, in group 2 at its own 0.3.
    expect(vertex(6).map((v) => Number(v.toFixed(2)))).toEqual([
      0, 0, 10, 40, 10, 50, 19, 50, 2, 1, 2, 0.3,
    ]);
  });
});
