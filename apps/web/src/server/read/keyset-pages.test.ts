/**
 * A keyset walk reads every row once.
 *
 * What breaks if this fails: a ledger read over a table being written counts a topic twice (a
 * row inserted mid-walk shifts every later offset page by one) or skips one (a row removed).
 */

import { describe, expect, it } from 'vitest';
import { readAllAfter } from './keyset-pages';

interface Row {
  readonly at: number;
  readonly id: string;
}

/** A table sorted newest first on (at, id), read by keyset; `between` runs before each page. */
const table = (rows: Row[], between: (page: number) => void = () => {}) => {
  let page = 0;
  return async (after: Row | null, size: number): Promise<Row[]> => {
    between(page++);
    const sorted = [...rows].sort((a, b) => b.at - a.at || b.id.localeCompare(a.id));
    return sorted
      .filter(
        (row) => after === null || row.at < after.at || (row.at === after.at && row.id < after.id)
      )
      .slice(0, size);
  };
};

const keyOf = (row: Row): Row => row;

const indexOf = (rows: readonly Row[], id: string): number =>
  rows.findIndex((row) => row.id === id);

describe('readAllAfter', () => {
  const rows: Row[] = [
    { at: 5, id: 'e' },
    { at: 4, id: 'd' },
    { at: 4, id: 'c' },
    { at: 3, id: 'b' },
    { at: 1, id: 'a' },
  ];

  it('reads every row once, page after page, a tie on the time kept apart by the id', async () => {
    await expect(readAllAfter(table([...rows]), keyOf, 2)).resolves.toEqual(rows);
  });

  it('neither repeats nor skips a row when one is written or removed mid-walk', async () => {
    const live = [...rows];
    const walk = table(live, (page) => {
      if (page === 1) live.push({ at: 9, id: 'new' });
      if (page === 2) live.splice(indexOf(live, 'd'), 1);
    });
    // By offset this walk reads e d | d c | a: d twice, b never.
    const read = await readAllAfter(walk, keyOf, 2);
    expect(read.map((row) => row.id)).toEqual(['e', 'd', 'c', 'b', 'a']);
  });

  it('stops on a short page, and on an empty one', async () => {
    await expect(readAllAfter(table(rows.slice(0, 4)), keyOf, 2)).resolves.toHaveLength(4);
    await expect(readAllAfter(table([]), keyOf, 2)).resolves.toEqual([]);
  });

  it('fails as its page fails', async () => {
    const down = async (): Promise<Row[]> => Promise.reject(new Error('down'));
    await expect(readAllAfter(down, keyOf, 2)).rejects.toThrow('down');
  });
});
