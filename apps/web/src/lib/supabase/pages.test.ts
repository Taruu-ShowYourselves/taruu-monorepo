import { describe, expect, it, vi } from 'vitest';
import { readAllPages } from './pages';

describe('readAllPages', () => {
  it('reads page after page until a short one', async () => {
    const rows = Array.from({ length: 5 }, (_, i) => i);
    const pageOf = vi.fn(async (from: number, to: number) => rows.slice(from, to + 1));
    await expect(readAllPages(pageOf, 2)).resolves.toEqual([0, 1, 2, 3, 4]);
    expect(pageOf.mock.calls).toEqual([
      [0, 1],
      [2, 3],
      [4, 5],
    ]);
  });

  it('reads one more empty page when the rows end on a page boundary', async () => {
    const pageOf = vi.fn(async (from: number) => (from < 4 ? [from, from + 1] : []));
    await expect(readAllPages(pageOf, 2)).resolves.toEqual([0, 1, 2, 3]);
    expect(pageOf).toHaveBeenCalledTimes(3);
  });

  it('fails when a page fails, never returning what it had so far', async () => {
    const pageOf = vi.fn(async (from: number) => {
      if (from > 0) throw new Error('down');
      return [1, 2];
    });
    await expect(readAllPages(pageOf, 2)).rejects.toThrow('down');
  });
});
