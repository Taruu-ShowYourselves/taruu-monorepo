import { describe, expect, it } from 'vitest';
import { hoursLeft, pressureOf, rankByPressure, urgencyOf } from './pressure';
import { PRESSURE } from './params';
import type { SceneVote } from './domain';

const NOW = Date.parse('2026-09-27T12:00:00Z');
const inHours = (h: number) => new Date(NOW + h * 3_600_000).toISOString();

const vote = (id: string, heat: number, closesInHours: number, participants = 0): SceneVote => ({
  id,
  title: id,
  municipality: 'm',
  category: null,
  heat,
  participants,
  endDate: inHours(closesInHours),
});

describe('urgencyOf', () => {
  it('is 1 at the close, halves each half-life, 0 when unknown', () => {
    expect(urgencyOf(inHours(0), NOW)).toBe(1);
    expect(urgencyOf(inHours(-5), NOW)).toBe(1);
    expect(urgencyOf(inHours(PRESSURE.urgencyHalfLifeHours), NOW)).toBeCloseTo(0.5);
    expect(urgencyOf('not a date', NOW)).toBe(0);
  });
});

describe('pressureOf', () => {
  it('stays in 0-1 for any input', () => {
    for (const heat of [-50, 0, 50, 100, 500, Number.NaN]) {
      for (const hours of [-5, 0, 3, 1000]) {
        const p = pressureOf(vote('a', heat, hours), NOW);
        expect(p).toBeGreaterThanOrEqual(0);
        expect(p).toBeLessThanOrEqual(1);
      }
    }
  });

  it('rises with heat and with urgency', () => {
    const base = pressureOf(vote('a', 40, 72), NOW);
    expect(pressureOf(vote('a', 80, 72), NOW)).toBeGreaterThan(base);
    expect(pressureOf(vote('a', 40, 2), NOW)).toBeGreaterThan(base);
  });
});

describe('rankByPressure', () => {
  it('orders most pressing first and is total', () => {
    const ranked = rankByPressure(
      [vote('cold', 5, 400), vote('hot', 90, 400), vote('soon', 20, 1)],
      NOW
    );
    expect(ranked.map((r) => r.vote.id)[0]).toBe('hot');
    expect(ranked.map((r) => r.rank)).toEqual([0, 1, 2]);
  });

  it('is invariant to participation - displayed, never weighted', () => {
    const quiet = [vote('a', 30, 10, 0), vote('b', 60, 90, 0), vote('c', 45, 30, 0)];
    const busy = quiet.map((v, i) => ({ ...v, participants: 10_000 * (3 - i) }));
    const ids = (votes: SceneVote[]) => rankByPressure(votes, NOW).map((r) => r.vote.id);
    expect(ids(busy)).toEqual(ids(quiet));
  });

  it('takes no activity input - ballot timing can pulse a story, never move it', () => {
    expect(rankByPressure.length).toBe(2);
    expect(pressureOf.length).toBe(2);
  });
});

describe('hoursLeft', () => {
  it('never goes negative', () => {
    expect(hoursLeft(inHours(-3), NOW)).toBe(0);
    expect(hoursLeft(inHours(5), NOW)).toBeCloseTo(5);
    expect(hoursLeft('x', NOW)).toBeNull();
  });
});
