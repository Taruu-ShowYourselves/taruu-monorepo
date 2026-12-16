import { DEFAULT_BALLOT_OPTIONS, KNESSET_SCOPE, MUNICIPALITY_GEO } from '@sync/shared';
import { describe, expect, it } from 'vitest';
import { AGE_BANDS } from './breakdown';
import {
  DEMO_DESK,
  DEMO_DESK_PACE,
  deskArrivalAt,
  deskClosesAt,
  deskElapsedAt,
  deskLandedToday,
  deskOptionsAt,
  deskPlacesOf,
  DEMO_DESK_PLACES,
  deskTickAt,
  deskTrendDriftAt,
  deskTrendOf,
  isDemoDeskId,
} from './demo-desk';

const TICK = deskTickAt(Date.UTC(2026, 11, 15, 10, 0, 0));
const total = (counts: readonly { votes: number }[]) =>
  counts.reduce((sum, option) => sum + option.votes, 0);

describe('DEMO_DESK', () => {
  it('holds Knesset and municipal questions with unique ids and the house options', () => {
    expect(DEMO_DESK.some((vote) => vote.place === KNESSET_SCOPE)).toBe(true);
    expect(DEMO_DESK.some((vote) => vote.place !== KNESSET_SCOPE)).toBe(true);
    expect(new Set(DEMO_DESK.map((vote) => vote.id)).size).toBe(DEMO_DESK.length);
    for (const vote of DEMO_DESK) {
      expect(vote.options.map((option) => option.label)).toEqual([...DEFAULT_BALLOT_OPTIONS]);
      expect(vote.lean.reduce((sum, share) => sum + share, 0)).toBeCloseTo(1, 6);
      expect(isDemoDeskId(vote.id)).toBe(true);
      if (vote.place === KNESSET_SCOPE) expect(vote.chamberVote).toHaveLength(3);
      else expect(vote.councilSeats).toBeGreaterThan(0);
    }
  });
});

describe('the window clock', () => {
  it('never prints fewer answers later in the same window', () => {
    for (const vote of DEMO_DESK) {
      const left = deskClosesAt(vote, TICK) / DEMO_DESK_PACE.tickMs - TICK;
      const later = TICK + Math.min(5000, Math.max(0, left - 1));
      expect(total(deskOptionsAt(vote, later))).toBeGreaterThanOrEqual(
        total(deskOptionsAt(vote, TICK))
      );
    }
  });

  it('closes in the future and starts the count again when the close comes round', () => {
    const now = TICK * DEMO_DESK_PACE.tickMs;
    for (const vote of DEMO_DESK) {
      const closes = deskClosesAt(vote, TICK);
      expect(closes).toBeGreaterThan(now);
      expect(closes - now).toBeLessThanOrEqual(vote.windowDays * 24 * 60 * 60 * 1000);
      const reopened = Math.ceil(closes / DEMO_DESK_PACE.tickMs);
      expect(deskElapsedAt(vote, reopened)).toBeLessThan(2);
      expect(total(deskOptionsAt(vote, reopened))).toBeLessThan(total(deskOptionsAt(vote, TICK)));
    }
  });

  it('counts the day from midnight in Jerusalem', () => {
    // The first tick at or after midnight (22:00 UTC in December).
    const midnight = Math.ceil(Date.UTC(2026, 11, 14, 22, 0, 0) / DEMO_DESK_PACE.tickMs);
    expect(deskLandedToday(midnight)).toBe(0);
    expect(deskLandedToday(midnight + 100)).toBe(100);
  });
});

describe('deskArrivalAt', () => {
  it('is a pure function of the tick', () => {
    const run = Array.from({ length: 200 }, (_, at) => deskArrivalAt(TICK + at));
    expect(Array.from({ length: 200 }, (_, at) => deskArrivalAt(TICK + at))).toEqual(run);
  });

  it('lands in a real vote, option, age band and town', () => {
    const towns = new Set(MUNICIPALITY_GEO.map((town) => town.name));
    const ages = new Set(AGE_BANDS.map((band) => band.value));
    for (let at = 0; at < 500; at += 1) {
      const arrival = deskArrivalAt(TICK + at);
      const vote = DEMO_DESK.find((item) => item.id === arrival.voteId);
      expect(vote).toBeDefined();
      expect(vote?.options[arrival.position]?.id).toBe(arrival.optionId);
      expect(ages.has(arrival.age)).toBe(true);
      if (vote?.place === KNESSET_SCOPE) expect(towns.has(arrival.town)).toBe(true);
      else expect(arrival.town).toBe(vote?.place);
    }
  });

  it('draws busier questions more often', () => {
    const counts = new Map<string, number>();
    for (let at = 0; at < 4000; at += 1) {
      const { voteId } = deskArrivalAt(TICK + at);
      counts.set(voteId, (counts.get(voteId) ?? 0) + 1);
    }
    const busiest = DEMO_DESK.reduce((high, vote) => (vote.pull > high.pull ? vote : high));
    const quietest = DEMO_DESK.reduce((low, vote) => (vote.pull < low.pull ? vote : low));
    expect(counts.get(busiest.id) ?? 0).toBeGreaterThan(counts.get(quietest.id) ?? 0);
  });
});

describe('deskTrendOf', () => {
  it('returns the configured points, each a share', () => {
    for (const vote of DEMO_DESK) {
      const trend = deskTrendOf(vote, TICK);
      expect(trend).toHaveLength(DEMO_DESK_PACE.trendPoints);
      for (const point of trend) {
        expect(point).toBeGreaterThanOrEqual(0);
        expect(point).toBeLessThanOrEqual(1);
      }
    }
  });

  it('holds every settled point still within a step, and moves only the stretch filling', () => {
    const { trendStepTicks } = DEMO_DESK_PACE;
    const start = TICK - (TICK % trendStepTicks);
    for (const vote of DEMO_DESK) {
      const early = deskTrendOf(vote, start + 1);
      const late = deskTrendOf(vote, start + trendStepTicks - 1);
      expect(late.slice(0, -1)).toEqual(early.slice(0, -1));
    }
  });

  it('settles the filling stretch into the history when the step comes round', () => {
    const { trendStepTicks } = DEMO_DESK_PACE;
    const next = TICK - (TICK % trendStepTicks) + trendStepTicks;
    for (const vote of DEMO_DESK) {
      const before = deskTrendOf(vote, next - 1);
      const after = deskTrendOf(vote, next);
      expect(after.slice(0, -2)).toEqual(before.slice(1, -1));
      expect(after.at(-1)).toBe(after.at(-2));
      // The filling stretch arrives where it settles: no jump at the step.
      expect(Math.abs((before.at(-1) ?? 0) - (after.at(-2) ?? 0))).toBeLessThan(0.01);
    }
  });
});

describe('deskTrendDriftAt', () => {
  it('runs from 0 at a settled point up to under 1 before the next', () => {
    const { trendStepTicks } = DEMO_DESK_PACE;
    const start = TICK - (TICK % trendStepTicks);
    expect(deskTrendDriftAt(start)).toBe(0);
    expect(deskTrendDriftAt(start + trendStepTicks / 2)).toBeCloseTo(0.5);
    expect(deskTrendDriftAt(start + trendStepTicks - 1)).toBeLessThan(1);
    expect(deskTrendDriftAt(start + trendStepTicks)).toBe(0);
  });
});

describe('deskPlacesOf', () => {
  const counts = [70000, 20000, 6000];

  it('splits a national ballot over the largest towns, each a real place on the map', () => {
    const vote = DEMO_DESK.find((item) => item.place === KNESSET_SCOPE);
    expect(vote).toBeDefined();
    if (!vote) return;
    const places = deskPlacesOf(vote, counts);
    expect(places).toHaveLength(DEMO_DESK_PLACES.reach);
    const towns = new Set(MUNICIPALITY_GEO.map((town) => town.name));
    for (const place of places) {
      expect(towns.has(place.town)).toBe(true);
      expect(place.counts).toHaveLength(counts.length);
      for (const count of place.counts) expect(count).toBeGreaterThanOrEqual(0);
    }
    const placed = places.reduce((sum, place) => sum + place.counts.reduce((a, b) => a + b, 0), 0);
    expect(placed).toBeLessThanOrEqual(counts.reduce((a, b) => a + b, 0) + DEMO_DESK_PLACES.reach);
  });

  it('leans a town the same way on every bill that tilts the same way', () => {
    const tilted = DEMO_DESK.filter((item) => item.place === KNESSET_SCOPE && item.cuts.tilt > 0);
    expect(tilted.length).toBeGreaterThanOrEqual(2);
    const [a, b] = tilted;
    const sideOf = (place: { counts: readonly number[] }, vote: typeof a) =>
      Math.sign(
        (place.counts[0] ?? 0) / Math.max(1, (place.counts[0] ?? 0) + (place.counts[1] ?? 0)) -
          (vote.lean[0] ?? 0) / ((vote.lean[0] ?? 0) + (vote.lean[1] ?? 0))
      );
    const first = deskPlacesOf(a, counts);
    const second = deskPlacesOf(b, counts);
    expect(second).toHaveLength(first.length);
    first.forEach((place, index) => {
      expect(sideOf(place, a)).toBe(sideOf(second[index], b));
    });
  });

  it('has no places below a municipal ballot', () => {
    const vote = DEMO_DESK.find((item) => item.place !== KNESSET_SCOPE);
    if (vote) expect(deskPlacesOf(vote, counts)).toEqual([]);
  });
});
