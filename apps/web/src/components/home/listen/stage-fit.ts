/**
 * How large the town map's bubbles may be (board `Listen-B`, its layout rule): a bubble is
 * floor + reach × span, the floor a requirement (the touch target) and the span the largest that
 * lets the bubbles, wrapped in rows the way flex-wrap breaks them, fill the frame without a
 * last row of orphans. Pure: the island measures the stage and hands the numbers in.
 */

export interface Box {
  readonly w: number;
  readonly h: number;
}

export interface Row extends Box {
  /** How many marks the row holds. */
  readonly n: number;
}

/** Greedy rows, the way flex-wrap breaks them: a mark joins the row it fits in, else opens one. */
export const rowsOf = (boxes: readonly Box[], width: number, gap: number): readonly Row[] =>
  boxes.reduce<readonly Row[]>((rows, { w, h }) => {
    const row = rows[rows.length - 1];
    return row !== undefined && row.w + gap + w <= width
      ? [...rows.slice(0, -1), { w: row.w + gap + w, h: Math.max(row.h, h), n: row.n + 1 }]
      : [...rows, { w, h, n: 1 }];
  }, []);

/** The rows' height, their gaps between them. */
export const heightOf = (rows: readonly Row[], gap: number): number =>
  rows.reduce((sum, row) => sum + row.h, 0) + gap * Math.max(0, rows.length - 1);

/** No orphan row: the last keeps at least half as many marks as the fullest. */
export const balanced = (rows: readonly Row[]): boolean =>
  rows.length < 2 || (rows[rows.length - 1]?.n ?? 0) * 2 >= Math.max(...rows.map((row) => row.n));

/** The largest span in [0, most], on a grid of `step`, that fits; 0 when none does. */
export const largestSpan = (
  fits: (span: number) => boolean,
  most: number,
  step: number
): number => {
  const steps = Math.floor(Math.max(0, most) / step);
  for (let k = 0; k <= steps; k += 1) {
    const span = most - k * step;
    if (fits(span)) return span;
  }
  return 0;
};

export interface BubbleFit {
  /** Each bubble's reach, 0 to 1 (`reachOf`), in the map's order. */
  readonly reaches: readonly number[];
  /** The smallest bubble's diameter, px. */
  readonly floor: number;
  /** The field the bubbles wrap in, px. */
  readonly width: number;
  readonly frame: number;
  /** The gap between bubbles, both ways, px. */
  readonly gap: number;
  /** The span's grid, px. */
  readonly step?: number;
}

/** The diameters of the map's bubbles at a span. */
export const diametersOf = (reaches: readonly number[], floor: number, span: number) =>
  reaches.map((reach) => floor + reach * span);

/** The largest span whose rows fit the frame without orphans; never wider than the field. */
export const bubbleSpanOf = ({
  reaches,
  floor,
  width,
  frame,
  gap,
  step = 1,
}: BubbleFit): number => {
  if (reaches.length === 0 || width <= 0 || frame <= 0) return 0;
  const fits = (span: number) => {
    const rows = rowsOf(
      diametersOf(reaches, floor, span).map((d) => ({ w: d, h: d })),
      width,
      gap
    );
    return heightOf(rows, gap) <= frame && balanced(rows);
  };
  return largestSpan(fits, Math.max(0, width - floor), step);
};
