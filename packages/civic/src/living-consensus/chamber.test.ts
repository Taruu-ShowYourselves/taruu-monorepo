import { KNESSET_SCOPE, KNESSET_SEATS } from '@sync/shared';
import { describe, expect, it } from 'vitest';
import { apportion, chamberOf, HEMICYCLE, hemicycle, seatOwners } from './chamber';
import { tallyOf, type TallyOption } from './tally';

const tallyFrom = (counts: readonly number[]) =>
  tallyOf(
    counts.map(
      (votes, index): TallyOption => ({
        id: `o${index}`,
        label: `o${index}`,
        createdAt: `2026-01-0${index + 1}T00:00:00.000Z`,
        votes,
      })
    ),
    new Map()
  );

describe('chamberOf', () => {
  it('seats the Knesset at its size, a council at its own, and the rest per hundred', () => {
    expect(chamberOf(KNESSET_SCOPE)).toEqual({ kind: 'knesset', seats: KNESSET_SEATS });
    expect(chamberOf('חיפה', 31)).toEqual({ kind: 'council', seats: 31 });
    expect(chamberOf('חיפה')).toEqual({ kind: 'hundred', seats: 100 });
    expect(chamberOf('חיפה', 0).kind).toBe('hundred');
    expect(chamberOf('חיפה', 2.5).kind).toBe('hundred');
  });
});

describe('apportion (D3)', () => {
  const samples: number[][] = [
    [31250, 8640, 2210],
    [1, 1, 1],
    [0, 0, 7],
    [50, 50, 0],
    [9870, 9010, 2160],
    [0, 0, 0],
  ];

  it('seats exactly the chamber for any tally with answers', () => {
    for (const seats of [9, 27, 31, 100, 120]) {
      for (const counts of samples.filter((sample) => sample.some((count) => count > 0))) {
        const parts = apportion(tallyFrom(counts), { kind: 'council', seats });
        expect(parts.reduce((sum, part) => sum + part, 0)).toBe(seats);
      }
    }
  });

  it('never gives a larger count fewer seats', () => {
    for (const counts of samples) {
      const parts = apportion(tallyFrom(counts), { kind: 'knesset', seats: 120 });
      counts.forEach((a, i) => {
        counts.forEach((b, j) => {
          if (a > b) expect(parts[i]).toBeGreaterThanOrEqual(parts[j] ?? 0);
        });
      });
    }
  });

  it('seats no one while there are no answers', () => {
    expect(apportion(tallyFrom([0, 0, 0]), { kind: 'knesset', seats: 120 })).toEqual([0, 0, 0]);
  });
});

describe('hemicycle (D4)', () => {
  it('lays every seat inside the half-annulus without overlap, for 9 to 150 seats', () => {
    for (let count = 9; count <= 150; count += 1) {
      const { seats, dot, rows } = hemicycle(count);
      expect(seats).toHaveLength(count);
      expect(rows).toBeGreaterThanOrEqual(1);
      for (const seat of seats) {
        const radius = Math.hypot(seat.x, seat.y);
        expect(radius).toBeGreaterThanOrEqual(HEMICYCLE.well - 1e-9);
        expect(radius).toBeLessThanOrEqual(1 + 1e-9);
        expect(seat.y).toBeGreaterThan(0);
      }
      for (let a = 0; a < seats.length; a += 1) {
        for (let b = a + 1; b < seats.length; b += 1) {
          const gap = Math.hypot(seats[a].x - seats[b].x, seats[a].y - seats[b].y);
          expect(gap).toBeGreaterThanOrEqual(2 * dot - 1e-9);
        }
      }
    }
  });

  it('orders seats from the start side round to the end', () => {
    const { seats } = hemicycle(120);
    seats.forEach((seat, index) => {
      if (index > 0) expect(seat.angle).toBeGreaterThanOrEqual(seats[index - 1].angle);
    });
    expect(seats[0].x).toBeGreaterThan(0);
    expect(seats[seats.length - 1].x).toBeLessThan(0);
  });

  it('draws nothing for no seats', () => {
    expect(hemicycle(0).seats).toEqual([]);
  });
});

describe('seatOwners', () => {
  it('lays the blocks in the order given', () => {
    expect(seatOwners([2, 1, 3], [0, 2, 1])).toEqual([0, 0, 2, 2, 2, 1]);
  });
});
