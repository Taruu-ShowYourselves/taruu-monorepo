/**
 * Where a trend's points sit (docs/HOME_VOTE_DESK.md §2, The trend runs).
 * Pure: the server and the browser place the same line.
 *
 * Across: evenly, oldest first; or, for a running trend, the settled
 * points slid toward the past by how far the filling stretch has run
 * (`drift`, 0-1), the newest point held at the end, and the line entering
 * at the start where the slide has carried its oldest point out.
 *
 * Up: the share against a half-span either side of the even mark. A still
 * trend spans every share; a running one opens in steps of `SPAN_STEP` as
 * far as the line strays, so it fills its height and the even mark stays
 * its middle, and noise under a step never reads as a swing.
 */

/** A point: across 0-1 from the oldest end, and its share 0-1. */
export interface TrendPlace {
  readonly across: number;
  readonly share: number;
}

const EVEN = 0.5;
/** The running scale's step either side of the even mark: a twentieth of the answers. */
export const SPAN_STEP = 0.05;

/** The points across the chart; `drift` slides a running trend (three points at least). */
export function trendPlaces(points: readonly number[], drift?: number): TrendPlace[] {
  const last = points.length - 1;
  if (drift === undefined || last < 2) {
    return points.map((share, index) => ({ across: index / Math.max(1, last), share }));
  }
  const [oldest = EVEN, next = EVEN] = points;
  return [
    // Where the slide has carried the oldest point out, the line enters on its way to the next.
    { across: 0, share: oldest + (next - oldest) * drift },
    ...points.slice(1, last).map((share, at) => ({ across: (at + 1 - drift) / (last - 1), share })),
    { across: 1, share: points[last] ?? EVEN },
  ];
}

/** How far either side of the even mark the chart reaches. */
export function trendHalfSpan(points: readonly number[], running: boolean): number {
  if (!running) return EVEN;
  const stray = points.reduce((far, share) => Math.max(far, Math.abs(share - EVEN)), 0);
  // Steps as printed to nine places, so a stray of exactly two steps opens two, not three.
  const steps = Math.ceil(Number((stray / SPAN_STEP).toFixed(9)));
  return Math.min(EVEN, Math.max(1, steps) * SPAN_STEP);
}
