import { describe, expect, it } from 'vitest';
import { cascadeDelayMs, instrument, MARK_BOX, SHIMMER } from '@sync/civic/press/ledger-marks';
import { labelGlyph, LABEL_GROUPS, labelPhases } from './labels';

describe('the labels', () => {
  it('lays every stroke of a shimmering instrument in the document as the guide draws it, the hollow dots among them, each with its group and own opacity', () => {
    const rect = { x: 100, y: 50, width: MARK_BOX.width * 2, height: MARK_BOX.height * 2 };
    const box = { x: 92, y: 42, width: rect.width + 16, height: rect.height + 16 };
    const glyph = labelGlyph('dots', 267, rect, box);
    expect(glyph.box).toEqual(box);
    // Every dot prints: the shimmer's faintest stands above the floor.
    expect(glyph.strokes).toHaveLength(instrument('dots', 267).length);
    const [first, second] = glyph.strokes;
    expect(first).toMatchObject({ shape: 'circle', cx: 110, cy: 68, group: 0 });
    expect(second).toMatchObject({ group: 1 });
    expect(new Set(glyph.strokes.map(({ opacity }) => opacity))).toEqual(new Set([0.9, 0.3]));
    const tally = labelGlyph('tally', 12, rect, box);
    expect(tally.strokes.every(({ shape }) => shape === 'segment')).toBe(true);
    // A line keeps the weight the guide draws it at: two units, doubled.
    expect(tally.strokes[0]!.half).toBe(2);
  });

  it("gives each group the shimmer from its delay on, the stroke's own opacity before it and under reduced motion", () => {
    expect(LABEL_GROUPS).toBeLessThanOrEqual(4);
    const trough = SHIMMER.ms * SHIMMER.trough.at;
    expect(labelPhases(0, false)).toEqual([1, -1, -1, -1]);
    expect(labelPhases(cascadeDelayMs(SHIMMER.cascade, 2) + trough, false)[2]).toBeCloseTo(
      SHIMMER.trough.opacity
    );
    const early = labelPhases(cascadeDelayMs(SHIMMER.cascade, 2) - 1, false);
    expect(early.slice(2)).toEqual([-1, -1]);
    expect(labelPhases(10_000, true)).toEqual([-1, -1, -1, -1]);
  });
});
