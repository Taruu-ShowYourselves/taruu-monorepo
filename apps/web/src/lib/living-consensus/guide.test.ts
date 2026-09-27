import { describe, expect, it } from 'vitest';
import { contourCount, guideSize, hatchCount, markOffset, regionData } from './guide';
import { DIFFUSION } from './params';
import type { SceneVote } from './domain';

describe('guideSize', () => {
  it('keeps the model width and the surface aspect, on the 8-px latent grid', () => {
    const size = guideSize({ width: 1544, height: 546 });
    expect(size.width).toBe(DIFFUSION.guideWidth);
    expect(size.height % 8).toBe(0);
    expect(Math.abs(size.height / size.width - 546 / 1544)).toBeLessThan(0.02);
  });

  it('stays inside the height bounds for extreme surfaces', () => {
    expect(guideSize({ width: 4000, height: 300 }).height).toBe(DIFFUSION.guideMinHeight);
    expect(guideSize({ width: 390, height: 900 }).height).toBe(DIFFUSION.guideMaxHeight);
    expect(guideSize({ width: 0, height: 0 }).height).toBe(DIFFUSION.guideMinHeight);
  });
});

describe('regionData', () => {
  it('draws one mark per topic from heat alone, clamped to 0-1', () => {
    const data = regionData([{ heat: 100 }, { heat: 50 }, { heat: 150 }, { heat: -5 }]);
    expect(data.marks).toEqual([1, 0.5, 1, 0]);
    expect(data.heat).toBeCloseTo(0.625);
  });

  it('caps the marks, never the heat', () => {
    const votes = Array.from({ length: DIFFUSION.marksMax + 10 }, () => ({
      heat: 40,
    }));
    const data = regionData(votes);
    expect(data.marks).toHaveLength(DIFFUSION.marksMax);
    expect(data.heat).toBeCloseTo(0.4);
  });

  it('ignores every field but heat - participation never shapes the sketch', () => {
    const base = {
      id: 'a',
      title: 't',
      municipality: 'm',
      category: null,
      endDate: '',
    };
    const vote = (participants: number): SceneVote => ({ ...base, heat: 30, participants });
    const quiet = regionData([vote(0)]);
    const busy = regionData([vote(9000)]);
    expect(busy).toEqual(quiet);
  });

  it('is empty for an empty region', () => {
    expect(regionData([])).toEqual({ heat: 0, marks: [] });
  });
});

describe('contourCount', () => {
  it('maps mean heat onto 0..contoursMax rings', () => {
    expect(contourCount(0)).toBe(0);
    expect(contourCount(1)).toBe(DIFFUSION.contoursMax);
    expect(contourCount(2)).toBe(DIFFUSION.contoursMax);
  });
});

describe('markOffset', () => {
  it('keeps every mark inside the spread radius', () => {
    for (let i = 0; i < 40; i += 1) {
      const { x, y } = markOffset(i, 40, 100, 0.3);
      expect(Math.hypot(x, y)).toBeLessThanOrEqual(100 * DIFFUSION.markSpread + 1e-9);
    }
  });

  it('keeps earlier marks on their angle when a topic joins', () => {
    const before = markOffset(3, 10, 100, 0);
    const after = markOffset(3, 11, 100, 0);
    expect(Math.atan2(after.y, after.x)).toBeCloseTo(Math.atan2(before.y, before.x));
  });
});

describe('hatchCount', () => {
  it('maps pressure onto 0..hatchMax lines, none without a story', () => {
    expect(hatchCount(undefined)).toBe(0);
    expect(hatchCount(Number.NaN)).toBe(0);
    expect(hatchCount(0)).toBe(0);
    expect(hatchCount(1)).toBe(DIFFUSION.hatchMax);
    expect(hatchCount(5)).toBe(DIFFUSION.hatchMax);
  });
});
