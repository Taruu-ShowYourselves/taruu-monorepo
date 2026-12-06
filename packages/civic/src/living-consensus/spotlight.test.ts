/**
 * The spotlight's geometry (docs/HOME_SPOTLIGHT.md §3.2, S1).
 *
 * What breaks if this fails: the cascade prints a vote on the wrong side of
 * the spotlight, the spotlight wraps from the most pressing vote to the
 * least, a control stays enabled at its end, a reload opens on another vote
 * than its link names, or a hash that is not a vote's opens on a vote.
 */

import { describe, expect, it } from 'vitest';
import { DEMO_BOOTH } from './demo-booth';
import {
  canStep,
  clampSpotlight,
  spotlightHash,
  spotlightOf,
  spotlightPosition,
  spotlightSlots,
  spotlightStep,
  voteOfHash,
} from './spotlight';

const ID = '9fbe9d65-f059-4584-a4f6-0754a22d145a';

describe('spotlightSlots (S1)', () => {
  it('measures distance in reading order from the spotlight, never by screen side', () => {
    expect(spotlightSlots(5, 2, 2).map((slot) => slot.distance)).toEqual([-2, -1, 0, 1, 2]);
  });

  it('shows the votes within reach and parks the rest', () => {
    expect(spotlightSlots(7, 3, 1).map((slot) => slot.shown)).toEqual([
      false,
      false,
      true,
      true,
      true,
      false,
      false,
    ]);
  });

  it('fills both sides on the first vote: the set turns as a wheel, the shorter way round', () => {
    expect(spotlightSlots(5, 0, 2).map((slot) => slot.distance)).toEqual([0, 1, 2, -2, -1]);
    const slots = spotlightSlots(4, 0, 2);
    expect(slots.map((slot) => slot.distance)).toEqual([0, 1, 2, -1]);
    expect(slots.every((slot) => slot.shown)).toBe(true);
  });

  it('counts halfway round an even set forward', () => {
    expect(spotlightSlots(6, 0, 2).map((slot) => slot.distance)).toEqual([0, 1, 2, 3, -2, -1]);
  });

  it('clamps a spotlight past either end', () => {
    expect(spotlightSlots(3, 9, 1).map((slot) => slot.distance)).toEqual([1, -1, 0]);
    expect(spotlightSlots(3, -4, 1).map((slot) => slot.distance)).toEqual([0, 1, -1]);
  });

  it('prints one vote alone and no vote as no slot', () => {
    expect(spotlightSlots(1, 0, 2)).toEqual([{ index: 0, distance: 0, shown: true }]);
    expect(spotlightSlots(0, 0, 2)).toEqual([]);
  });
});

describe('spotlightStep and canStep (S1)', () => {
  it('moves in reading order and comes round past either end', () => {
    expect(spotlightStep(5, 2, 1)).toBe(3);
    expect(spotlightStep(5, 2, -1)).toBe(1);
    expect(spotlightStep(5, 4, 1)).toBe(0);
    expect(spotlightStep(5, 0, -1)).toBe(4);
  });

  it('lets the controls move from every vote of a set of two or more', () => {
    expect(canStep(5, 0, -1)).toBe(true);
    expect(canStep(5, 4, 1)).toBe(true);
    expect(canStep(2, 0, -1)).toBe(true);
  });

  it('goes nowhere with one vote or none', () => {
    expect(spotlightStep(1, 0, 1)).toBe(0);
    expect(spotlightStep(0, 0, 1)).toBe(0);
    for (const step of [-1, 1]) {
      expect(canStep(1, 0, step)).toBe(false);
      expect(canStep(0, 0, step)).toBe(false);
    }
  });

  it('treats a non-number spotlight as the first vote', () => {
    expect(clampSpotlight(4, Number.NaN)).toBe(0);
  });
});

describe('spotlightPosition', () => {
  it('counts the spotlight from 1', () => {
    expect(spotlightPosition(12, 2)).toEqual({ ordinal: 3, count: 12 });
    expect(spotlightPosition(0, 0)).toEqual({ ordinal: 0, count: 0 });
  });
});

describe('spotlightOf', () => {
  it("finds the reader's vote after a reorder and falls back to the first when it is gone", () => {
    expect(spotlightOf(['a', 'b', 'c'], 'c')).toBe(2);
    expect(spotlightOf(['a', 'b'], 'c')).toBe(0);
    expect(spotlightOf(['a', 'b'], null)).toBe(0);
  });
});

describe('the hash (S1)', () => {
  it("round-trips a record's vote id", () => {
    expect(voteOfHash(spotlightHash(ID))).toBe(ID);
    expect(voteOfHash(spotlightHash(ID.toUpperCase()))).toBe(ID);
  });

  it("round-trips the demo's invented votes, so its spotlight follows its link", () => {
    for (const vote of DEMO_BOOTH) expect(voteOfHash(spotlightHash(vote.id))).toBe(vote.id);
  });

  it('names no vote for any other hash', () => {
    expect(voteOfHash('')).toBeNull();
    expect(voteOfHash('#knesset-desk')).toBeNull();
    expect(voteOfHash('#v=not-a-vote')).toBeNull();
    expect(voteOfHash('#v=demo-booth-nowhere')).toBeNull();
    expect(voteOfHash(`#v=${ID}x`)).toBeNull();
  });
});
