import { describe, expect, it } from 'vitest';
import {
  atDepth,
  DUST_DEPTH,
  DUST_SLOTS,
  LEDGER_METRICS,
  MAP_PLATE_CUT,
  METRIC_DEPTH,
  METRIC_SLOTS,
  MOTIF_PATTERNS,
  MOTIF_PLATES,
  PLATE_DEPTH,
} from './field';

describe('the civic field', () => {
  it("pins one slot per reading, at the reading's own depth", () => {
    expect(METRIC_SLOTS).toHaveLength(LEDGER_METRICS.length);
    METRIC_SLOTS.forEach((slot, index) => {
      expect(slot.depth).toBe(LEDGER_METRICS.at(index)?.depth);
    });
  });

  it('prints depth as base + span * depth: far at the base, near at the top', () => {
    expect(atDepth(METRIC_DEPTH.scale, 0)).toBeCloseTo(0.7);
    expect(atDepth(METRIC_DEPTH.scale, 1)).toBeCloseTo(1.18);
    expect(atDepth(METRIC_DEPTH.opacity, 0.5)).toBeCloseTo(0.69);
    expect(atDepth(DUST_DEPTH.opacity, 1)).toBeCloseTo(0.66);
    expect(atDepth(PLATE_DEPTH.opacity, 0)).toBeCloseTo(0.05);
  });

  it('keeps every slot inside its field and every plate on a pattern', () => {
    for (const slot of [...METRIC_SLOTS, ...DUST_SLOTS, ...MOTIF_PLATES]) {
      expect(slot.x).toBeGreaterThanOrEqual(0);
      expect(slot.x).toBeLessThanOrEqual(1);
      expect(slot.y).toBeGreaterThanOrEqual(0);
      expect(slot.y).toBeLessThanOrEqual(1);
      expect(slot.depth).toBeGreaterThanOrEqual(0);
      expect(slot.depth).toBeLessThanOrEqual(1);
    }
    for (const plate of MOTIF_PLATES) expect(MOTIF_PATTERNS[plate.kind]).toBeDefined();
    expect(MAP_PLATE_CUT.length).toBeGreaterThanOrEqual(3);
  });
});
