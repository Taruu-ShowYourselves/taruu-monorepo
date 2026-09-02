import { describe, expect, it } from 'vitest';
import { KNESSET_SCOPE } from '@sync/shared';
import { trimFeedRun, type FeedTopicItem } from '@/app/[locale]/feed/feedData';

/**
 * The feed's print run. The contract under test: every desk keeps its lead
 * (the client's locality ordering must always find the reader's town), heat
 * spends the rest of the budget, no desk floods the run, and the run is
 * bounded no matter how large the ledger grows.
 */

const item = (id: string, scope: string, heat: number): FeedTopicItem =>
  ({ id, scope, isNational: scope === KNESSET_SCOPE, heat }) as FeedTopicItem;

const townRun = (town: string, count: number, baseHeat: number) =>
  Array.from({ length: count }, (_, i) =>
    item(`${town}-${i}`, town, baseHeat - i)
  );

describe('trimFeedRun', () => {
  it('passes a small ledger through untouched', () => {
    const items = [...townRun('חיפה', 3, 90), ...townRun('עכו', 2, 50)];
    expect(trimFeedRun(items)).toHaveLength(5);
  });

  it('caps a thousand-vote ledger at the run budget', () => {
    const items = Array.from({ length: 40 }, (_, t) =>
      townRun(`town-${t}`, 25, 1000 - t)
    ).flat();
    expect(items).toHaveLength(1000);
    expect(trimFeedRun(items).length).toBeLessThanOrEqual(150);
  });

  it('keeps every municipality lead, even a cold one', () => {
    const items = [
      ...townRun('hot-town', 25, 900),
      item('cold-lead', 'צפת', 1),
    ];
    const run = trimFeedRun(items);
    expect(run.some((entry) => entry.id === 'cold-lead')).toBe(true);
  });

  it('holds each town to its per-desk cap', () => {
    const items = [...townRun('flood', 200, 999), ...townRun('אחר', 2, 10)];
    const run = trimFeedRun(items);
    expect(run.filter((entry) => entry.scope === 'flood').length).toBeLessThanOrEqual(4);
  });

  it('gives the national desk its larger cap and no more', () => {
    const items = [
      ...townRun(KNESSET_SCOPE, 100, 800),
      ...townRun('חדרה', 3, 700),
    ];
    const run = trimFeedRun(items);
    const national = run.filter((entry) => entry.scope === KNESSET_SCOPE).length;
    expect(national).toBeLessThanOrEqual(30);
    expect(national).toBeGreaterThan(4);
  });

  it('spends the budget on the hottest topics after the leads', () => {
    const items = [
      ...townRun('א', 4, 100),
      ...townRun('ב', 4, 50),
    ];
    const run = trimFeedRun(items);
    // Both leads in, then heat order: town א's tail outranks town ב's.
    expect(run.filter((entry) => entry.scope === 'א')).toHaveLength(4);
  });
});
