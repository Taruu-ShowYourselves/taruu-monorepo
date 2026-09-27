/**
 * `in.(...)` filters over id lists of any length.
 *
 * Both Supabase transports carry the id list inside a bounded string: a
 * realtime subscription filter, and the request line of a PostgREST read.
 * Past either bound the call fails outright ("Unable to subscribe to
 * changes", HTTP 414), so every id list is split before it becomes a filter.
 */

export interface InFilterLimits {
  readonly maxValues: number;
  readonly maxChars: number;
  /** Everything around the list, e.g. `vote_id=in.()`. */
  readonly prefix: string;
}

/**
 * The request-line budget for one PostgREST `in` filter. Kong rejects request
 * lines past 8 KB - measured against the local stack: 200 UUIDs (7,504 chars)
 * read, 220 (8,244) fail with 414. The list is percent-encoded on the wire
 * (',' becomes '%2C'), and the base URL, select and other filters share the
 * line, so the raw budget stays well under half the edge. PostgREST itself
 * has no value cap.
 */
export const REST_IN_FILTER_MAX_CHARS = 3000;

/**
 * Split ids into filters, in a stable order: each chunk stays under both the
 * value cap and the character budget of the `in.(...)` filter it becomes.
 */
export function chunkIds(ids: readonly string[], limits: InFilterLimits): string[][] {
  const chunks: string[][] = [];
  let chunk: string[] = [];
  let chars = limits.prefix.length;
  for (const id of [...ids].sort()) {
    const cost = id.length + (chunk.length > 0 ? 1 : 0);
    if (chunk.length > 0 && (chunk.length >= limits.maxValues || chars + cost > limits.maxChars)) {
      chunks.push(chunk);
      chunk = [];
      chars = limits.prefix.length;
    }
    chars += id.length + (chunk.length > 0 ? 1 : 0);
    chunk.push(id);
  }
  if (chunk.length > 0) chunks.push(chunk);
  return chunks;
}

interface ChunkResult<Row> {
  readonly data: readonly Row[] | null;
  readonly error: unknown;
}

/**
 * Run one PostgREST read per chunk of `ids` and join the rows. The first
 * chunk to fail fails the whole read, so callers keep their one error path.
 */
export async function readInChunks<Row>(
  ids: readonly string[],
  column: string,
  read: (chunk: string[]) => PromiseLike<ChunkResult<Row>>
): Promise<{ data: Row[]; error: unknown }> {
  const chunks = chunkIds(ids, {
    maxValues: Number.POSITIVE_INFINITY,
    maxChars: REST_IN_FILTER_MAX_CHARS,
    prefix: `${column}=in.()`,
  });
  const results = await Promise.all(chunks.map(read));
  const failed = results.find((result) => result.error);
  if (failed) return { data: [], error: failed.error };
  return { data: results.flatMap((result) => [...(result.data ?? [])]), error: null };
}
