import { describe, expect, it, vi } from 'vitest';
import { chunkIds, readInChunks, REST_IN_FILTER_MAX_CHARS } from './in-filter';

const uuid = (i: number) => `${String(i).padStart(8, '0')}-0000-4000-8000-000000000000`;

describe('readInChunks', () => {
  it('reads every id once, each request under the budget, and joins the rows', async () => {
    const ids = Array.from({ length: 500 }, (_, i) => uuid(i));
    const read = vi.fn(async (chunk: string[]) => ({
      data: chunk.map((id) => ({ id })),
      error: null,
    }));

    const { data, error } = await readInChunks(ids, 'vote_id', read);

    expect(error).toBeNull();
    expect(data.map((row) => row.id)).toEqual([...ids].sort());
    expect(read.mock.calls.length).toBeGreaterThan(1);
    for (const [chunk] of read.mock.calls) {
      expect(`vote_id=in.(${chunk.join(',')})`.length).toBeLessThanOrEqual(
        REST_IN_FILTER_MAX_CHARS
      );
    }
  });

  it('fails the whole read when any chunk fails', async () => {
    const ids = Array.from({ length: 300 }, (_, i) => uuid(i));
    const failure = { message: 'URI too long' };
    let calls = 0;
    const read = async (chunk: string[]) =>
      calls++ === 1 ? { data: null, error: failure } : { data: chunk, error: null };

    expect(await readInChunks(ids, 'vote_id', read)).toEqual({ data: [], error: failure });
  });

  it('issues no request for no ids', async () => {
    const read = vi.fn();
    expect(await readInChunks([], 'vote_id', read)).toEqual({ data: [], error: null });
    expect(read).not.toHaveBeenCalled();
  });
});

describe('chunkIds', () => {
  it('splits on the value cap as well as the character budget', () => {
    const ids = Array.from({ length: 25 }, (_, i) => `v${i}`);
    const limits = { maxValues: 10, maxChars: 1000, prefix: 'id=in.()' };
    expect(chunkIds(ids, limits).map((chunk) => chunk.length)).toEqual([10, 10, 5]);
  });
});
