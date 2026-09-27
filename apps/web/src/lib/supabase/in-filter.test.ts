import { describe, expect, it, vi } from 'vitest';
import { chunkIds, queryInChunks, REST_REQUEST_LINE_MAX } from './in-filter';

const uuid = (i: number) => `${String(i).padStart(8, '0')}-0000-4000-8000-000000000000`;

/** The filter as PostgREST puts it on the request line. */
const onTheWire = (column: string, chunk: readonly (string | number)[]) =>
  `${column}=${encodeURIComponent(`in.(${chunk.join(',')})`)}`;

describe('queryInChunks', () => {
  it('sends every id once, each encoded filter within half the request line, and joins the rows', async () => {
    const ids = Array.from({ length: 500 }, (_, i) => uuid(i));
    const query = vi.fn(async (chunk: string[]) => ({
      data: chunk.map((id) => ({ id })),
      error: null,
    }));

    const { data, error } = await queryInChunks(ids, 'vote_id', query);

    expect(error).toBeNull();
    expect(data.map((row) => row.id)).toEqual([...ids].sort());
    expect(query.mock.calls.length).toBeGreaterThan(1);
    for (const [chunk] of query.mock.calls) {
      expect(onTheWire('vote_id', chunk).length).toBeLessThanOrEqual(REST_REQUEST_LINE_MAX / 2);
    }
  });

  it('takes numeric ids', async () => {
    const ids = Array.from({ length: 2000 }, (_, i) => 100_000 + i);
    const query = vi.fn(async (chunk: number[]) => ({ data: chunk, error: null }));
    const { data } = await queryInChunks(ids, 'roll_call_id', query);
    expect([...data].sort((a, b) => a - b)).toEqual(ids);
    for (const [chunk] of query.mock.calls) {
      expect(onTheWire('roll_call_id', chunk).length).toBeLessThanOrEqual(REST_REQUEST_LINE_MAX / 2);
    }
  });

  it('fails the whole call with the first failure in chunk order', async () => {
    const ids = Array.from({ length: 300 }, (_, i) => uuid(i));
    const failure = { message: 'URI too long' };
    let calls = 0;
    const query = async (chunk: string[]) =>
      calls++ === 1 ? { data: null, error: failure } : { data: chunk, error: null };

    expect(await queryInChunks(ids, 'vote_id', query)).toEqual({ data: [], error: failure });
  });

  it('issues no call for no ids', async () => {
    const query = vi.fn();
    expect(await queryInChunks([], 'vote_id', query)).toEqual({ data: [], error: null });
    expect(query).not.toHaveBeenCalled();
  });
});

describe('chunkIds', () => {
  it('splits on the value cap as well as the character budget', () => {
    const ids = Array.from({ length: 25 }, (_, i) => `v${i}`);
    const limits = { maxValues: 10, maxChars: 1000, prefix: 'id=in.()' };
    expect(chunkIds(ids, limits).map((chunk) => chunk.length)).toEqual([10, 10, 5]);
  });

  it('orders by code units, so a UUID hyphen is never collated away', () => {
    expect(chunkIds(['a-b', 'ab', 'a-c'], { maxValues: 10, maxChars: 100, prefix: '' })).toEqual([
      ['a-b', 'a-c', 'ab'],
    ]);
  });
});
