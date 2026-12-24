import { describe, expect, it } from 'vitest';
import { shiftPercentOf } from './ballot-briefing';
import { DEMO_DESK } from './demo-desk';
import { DEMO_DESK_BRIEFING_RECORDS, DEMO_DESK_BRIEFINGS } from './demo-desk-briefing';

describe("the desk demo's briefings", () => {
  const ids = new Set(DEMO_DESK.map((vote) => vote.id));

  it('belong to invented ballots only, and every invented ballot has one', () => {
    expect(Object.keys(DEMO_DESK_BRIEFINGS).filter((id) => !ids.has(id))).toEqual([]);
    expect([...ids].filter((id) => !(id in DEMO_DESK_BRIEFINGS))).toEqual([]);
  });

  it('give every ballot both sides and the groups it touches', () => {
    for (const briefing of Object.values(DEMO_DESK_BRIEFINGS)) {
      expect(briefing.brief?.sides?.for).toBeTruthy();
      expect(briefing.brief?.sides?.against).toBeTruthy();
      expect(briefing.impact?.groups.length).toBeGreaterThan(0);
    }
  });

  it('invent no proposers: no demo ballot names a member', () => {
    expect(Object.values(DEMO_DESK_BRIEFINGS).every((item) => item.proposers.length === 0)).toBe(
      true
    );
  });

  it('write only links the boundary keeps, so the desk drops none of them', () => {
    for (const [id, record] of Object.entries(DEMO_DESK_BRIEFING_RECORDS)) {
      const printed = DEMO_DESK_BRIEFINGS[id];
      expect(printed.brief?.sources.length).toBe(record.brief?.sources.length);
      expect(printed.history?.sources.length).toBe(record.history?.sources.length);
    }
    expect(DEMO_DESK_BRIEFINGS['demo-desk-teachers'].history?.sources.length).toBeGreaterThan(0);
  });

  it('chart on one scale with at most one bar marked as the proposal', () => {
    const charts = Object.values(DEMO_DESK_BRIEFINGS).flatMap((item) => [
      ...(item.brief?.compare ? [item.brief.compare] : []),
      ...(item.history?.charts ?? []),
    ]);
    expect(charts.length).toBeGreaterThan(0);
    for (const chart of charts) {
      expect(chart.bars.filter((bar) => bar.proposed).length).toBeLessThanOrEqual(1);
      expect(chart.bars.every((bar) => bar.value >= 0)).toBe(true);
    }
  });
});

describe('a shift between two readings', () => {
  it('is the whole percent it changed by, and none from nothing', () => {
    const shift = (from: number, to: number) => ({
      title: '',
      text: '',
      note: '',
      from: { label: 'a', value: from },
      to: { label: 'b', value: to },
    });
    expect(shiftPercentOf(shift(14888, 11624))).toBe(-22);
    expect(shiftPercentOf(shift(100, 150))).toBe(50);
    expect(shiftPercentOf(shift(0, 10))).toBe(0);
  });
});
