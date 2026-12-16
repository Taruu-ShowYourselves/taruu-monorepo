import { describe, expect, it } from 'vitest';
import { SPAN_STEP, trendHalfSpan, trendPlaces } from './trend-geometry';

describe('trendPlaces', () => {
  const points = [0.5, 0.6, 0.7, 0.8];

  it('spaces a still trend evenly, oldest first', () => {
    expect(trendPlaces(points).map((place) => place.across)).toEqual([0, 1 / 3, 2 / 3, 1]);
  });

  it('holds a running trend at rest where the filling stretch has just begun', () => {
    const places = trendPlaces(points, 0);
    expect(places[0]).toEqual({ across: 0, share: 0.5 });
    expect(places.at(-2)?.across).toBe(1);
    expect(places.at(-1)).toEqual({ across: 1, share: 0.8 });
  });

  it('slides the settled points toward the past, the newest held at the end', () => {
    const places = trendPlaces(points, 0.5);
    expect(places.map((place) => place.across)).toEqual([0, 0.25, 0.75, 1]);
    // The line enters halfway from the oldest point to the next.
    expect(places[0]?.share).toBeCloseTo(0.55);
    expect(places.at(-1)?.share).toBe(0.8);
  });
});

describe('trendHalfSpan', () => {
  it('spans every share on a still trend', () => {
    expect(trendHalfSpan([0.52, 0.55], false)).toBe(0.5);
  });

  it('opens a running trend in steps, as far as the line strays from the even mark', () => {
    expect(trendHalfSpan([0.52, 0.55], true)).toBeCloseTo(SPAN_STEP);
    expect(trendHalfSpan([0.5, 0.6], true)).toBeCloseTo(2 * SPAN_STEP);
    expect(trendHalfSpan([0.38, 0.61], true)).toBeCloseTo(3 * SPAN_STEP);
    expect(trendHalfSpan([0, 1], true)).toBe(0.5);
  });

  it('never opens under one step, so a flat line is not blown up', () => {
    expect(trendHalfSpan([0.5, 0.5001], true)).toBeCloseTo(SPAN_STEP);
  });
});
