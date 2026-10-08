import { describe, expect, it } from 'vitest';
import { MUNICIPALITIES, MUNICIPALITY_UNPLACED } from '@sync/shared';
import { FINDER_ENTRIES, finderEntriesFor } from './finder';

describe('the town finder', () => {
  it('finds every authority the site names, each once', () => {
    const names = FINDER_ENTRIES.map((entry) => entry.name);
    expect(new Set(names).size).toBe(names.length);
    expect([...names].sort()).toEqual([...(MUNICIPALITIES as readonly string[])].sort());
  });

  it('keeps the registry order, the largest first, and the unplaced after', () => {
    const placed = FINDER_ENTRIES.filter((entry) => entry.kind !== null);
    const populations = placed.map((entry) => entry.population ?? -1);
    expect(populations).toEqual([...populations].sort((a, b) => b - a));
    const unplaced = Object.keys(MUNICIPALITY_UNPLACED);
    expect(FINDER_ENTRIES.slice(-unplaced.length).map((entry) => entry.name).sort()).toEqual(unplaced.sort());
  });

  it("leads with the reader's own town, and with nothing when they chose none", () => {
    const town = FINDER_ENTRIES[10]!.name;
    const list = finderEntriesFor(town);
    expect(list[0]!.name).toBe(town);
    expect(list).toHaveLength(FINDER_ENTRIES.length);
    expect(finderEntriesFor(null)).toBe(FINDER_ENTRIES);
    expect(finderEntriesFor('not a town')).toBe(FINDER_ENTRIES);
  });
});
