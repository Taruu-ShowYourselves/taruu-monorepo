import { describe, expect, it } from 'vitest';
import type { CivicCategory } from '@sync/shared';
import type { HeardLedger } from '@sync/civic/living-consensus/claims';
import type { HeardTopic } from '@sync/civic/living-consensus/heard';
import { heardStripOf, stripStepOf } from './heard-strip';

const topic = (id: string, town: string, title: string, category: CivicCategory): HeardTopic => ({
  id,
  title,
  summary: null,
  town,
  category,
  urgency: null,
  comments: 0,
  reactions: 0,
  heardAt: '2026-12-01T00:00:00Z',
});

const ledgerOf = (
  total: number,
  categories: readonly { key: CivicCategory; count: number }[]
): HeardLedger => ({ total, towns: [], categories, days: [] });

const labelOf = (category: CivicCategory): string => `label:${category}`;

describe('heardStripOf', () => {
  it('keeps the categories with a family, in the ledger order, with their shares', () => {
    const strip = heardStripOf({
      ledger: ledgerOf(100, [
        { key: 'safety', count: 40 },
        { key: 'budget', count: 30 },
        { key: 'traffic', count: 30 },
      ]),
      examples: new Map([
        ['safety', [topic('1', 'חיפה', 'A', 'safety'), topic('2', 'חולון', 'B', 'safety')]],
        ['traffic', [topic('3', 'רמת גן', 'C', 'traffic')]],
      ]),
      labelOf,
      perTheme: 2,
    });
    expect(strip?.total).toBe(100);
    expect(
      strip?.themes.map(({ key, family, percent, label }) => [key, family, percent, label])
    ).toEqual([
      ['safety', 'red', 40, 'label:safety'],
      ['traffic', 'amber', 30, 'label:traffic'],
    ]);
    expect(strip?.themes[0]?.topics).toEqual([
      { town: 'חיפה', title: 'A' },
      { town: 'חולון', title: 'B' },
    ]);
  });

  it('keeps a category whose topics failed in the bar, quoting nothing', () => {
    const strip = heardStripOf({
      ledger: ledgerOf(10, [
        { key: 'safety', count: 6 },
        { key: 'housing', count: 4 },
      ]),
      examples: new Map([['safety', [topic('1', 'חיפה', 'A', 'safety')]]]),
      labelOf,
      perTheme: 2,
    });
    expect(strip?.themes.map((theme) => [theme.key, theme.topics.length])).toEqual([
      ['safety', 1],
      ['housing', 0],
    ]);
  });

  it('quotes at most the per-theme count', () => {
    const strip = heardStripOf({
      ledger: ledgerOf(5, [{ key: 'safety', count: 5 }]),
      examples: new Map([
        ['safety', ['a', 'b', 'c'].map((title, i) => topic(String(i), 'חיפה', title, 'safety'))],
      ]),
      labelOf,
      perTheme: 2,
    });
    expect(strip?.themes[0]?.topics).toHaveLength(2);
  });

  it('prints nothing with nothing heard or nothing to quote', () => {
    expect(
      heardStripOf({ ledger: ledgerOf(0, []), examples: new Map(), labelOf, perTheme: 2 })
    ).toBeNull();
    expect(
      heardStripOf({
        ledger: ledgerOf(8, [
          { key: 'budget', count: 5 },
          { key: 'safety', count: 3 },
        ]),
        examples: new Map(),
        labelOf,
        perTheme: 2,
      })
    ).toBeNull();
  });
});

describe('stripStepOf', () => {
  const strip = heardStripOf({
    ledger: ledgerOf(10, [
      { key: 'safety', count: 5 },
      { key: 'housing', count: 3 },
      { key: 'traffic', count: 2 },
    ]),
    examples: new Map([
      ['safety', [topic('1', 'חיפה', 'S1', 'safety'), topic('2', 'חולון', 'S2', 'safety')]],
      ['traffic', [topic('3', 'רמת גן', 'T1', 'traffic')]],
    ]),
    labelOf,
    perTheme: 2,
  });

  it('turns through the themes with topics, each round moving to the next topic', () => {
    if (strip === null) throw new Error('strip expected');
    const titles = [0, 1, 2, 3, 4].map((step) => stripStepOf(strip, step)?.topic.title);
    expect(titles).toEqual(['S1', 'T1', 'S2', 'T1', 'S1']);
    expect(stripStepOf(strip, 1)?.theme.key).toBe('traffic');
  });

  it('reads a negative or fractional step as its whole place from the start', () => {
    if (strip === null) throw new Error('strip expected');
    expect(stripStepOf(strip, -3)?.topic.title).toBe('S1');
    expect(stripStepOf(strip, 1.7)?.topic.title).toBe('T1');
  });
});
