import { describe, expect, it } from 'vitest';
import { balanced, bubbleSpanOf, diametersOf, heightOf, largestSpan, rowsOf } from './stage-fit';

const square = (d: number) => ({ w: d, h: d });

describe('rows the way flex-wrap breaks them', () => {
  it('fills a row until the next mark and its gap would pass the width', () => {
    const rows = rowsOf([40, 40, 30, 60].map(square), 100, 10);
    expect(rows).toEqual([
      { w: 90, h: 40, n: 2 },
      { w: 100, h: 60, n: 2 },
    ]);
    expect(heightOf(rows, 10)).toBe(110);
  });

  it('gives a mark wider than the field a row of its own', () => {
    expect(rowsOf([square(140), square(20)], 100, 10).map((row) => row.n)).toEqual([1, 1]);
  });

  it('calls a last row of fewer than half the fullest an orphan', () => {
    expect(
      balanced([
        { w: 0, h: 0, n: 6 },
        { w: 0, h: 0, n: 3 },
      ])
    ).toBe(true);
    expect(
      balanced([
        { w: 0, h: 0, n: 6 },
        { w: 0, h: 0, n: 2 },
      ])
    ).toBe(false);
    expect(balanced([{ w: 0, h: 0, n: 1 }])).toBe(true);
  });
});

describe('the largest span that fits', () => {
  it('walks down its grid from the most and stops at the first that fits', () => {
    expect(largestSpan((span) => span <= 37, 100, 5)).toBe(35);
    expect(largestSpan(() => false, 100, 5)).toBe(0);
  });

  it('sizes the bubbles to fill the frame, never past it and never wider than the field', () => {
    const reaches = [1, 0.8, 0.6, 0.5, 0.4, 0.3, 0.3, 0.2];
    const fit = { reaches, floor: 44, width: 340, frame: 510, gap: 8 };
    const span = bubbleSpanOf(fit);
    const rowsAt = (s: number) =>
      rowsOf(diametersOf(reaches, 44, s).map(square), fit.width, fit.gap);
    expect(span).toBeGreaterThan(0);
    expect(heightOf(rowsAt(span), fit.gap)).toBeLessThanOrEqual(fit.frame);
    expect(balanced(rowsAt(span))).toBe(true);
    expect(44 + span).toBeLessThanOrEqual(fit.width);
    // A step larger no longer fits the frame, or leaves an orphan row.
    const next = rowsAt(span + 1);
    expect(heightOf(next, fit.gap) > fit.frame || !balanced(next) || 44 + span + 1 > 340).toBe(
      true
    );
  });

  it('keeps every bubble at its floor where nothing larger fits, and draws nothing in no field', () => {
    expect(bubbleSpanOf({ reaches: [1, 1, 1], floor: 44, width: 44, frame: 44, gap: 8 })).toBe(0);
    expect(bubbleSpanOf({ reaches: [], floor: 44, width: 300, frame: 300, gap: 8 })).toBe(0);
    expect(bubbleSpanOf({ reaches: [1], floor: 44, width: 0, frame: 300, gap: 8 })).toBe(0);
  });
});
