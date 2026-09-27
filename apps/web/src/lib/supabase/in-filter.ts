/**
 * `in.(...)` filters over id lists of any length.
 *
 * Both Supabase transports carry the id list inside a bounded string: a
 * realtime subscription filter, and the request line of a PostgREST call.
 * Past either bound the call fails outright ("Unable to subscribe to
 * changes", HTTP 414), so every id list is split before it becomes a filter.
 * Every `.in()` over a caller-sized id list goes through here.
 */

export type FilterId = string | number;

export interface InFilterLimits {
  readonly maxValues: number;
  readonly maxChars: number;
  /** Everything around the list, e.g. `vote_id=in.()`. */
  readonly prefix: string;
  /** What one separator costs on the wire: 1 raw, 3 percent-encoded. */
  readonly separatorChars?: number;
}

/**
 * The longest request line Kong accepts: nginx's 8 KB header buffer. Measured
 * against the local stack: 200 UUIDs in one filter (7,504 chars) read, 220
 * (8,244) fail with 414.
 */
export const REST_REQUEST_LINE_MAX = 8 * 1024;

/**
 * The id list gets half the request line; the method, host path, select list
 * and the call's other filters share the rest.
 */
const REST_LIST_SHARE = 1 / 2;

/** PostgREST's filter limits: no value cap, a percent-encoded list on the line. */
const restLimits = (column: string): InFilterLimits => ({
  maxValues: Number.POSITIVE_INFINITY,
  maxChars: REST_REQUEST_LINE_MAX * REST_LIST_SHARE,
  prefix: `${column}=${encodeURIComponent('in.()')}`,
  separatorChars: encodeURIComponent(',').length,
});

/** Code-unit order: stable, and blind to locale collation (which ignores '-'). */
const byCodeUnits = (a: FilterId, b: FilterId): number =>
  String(a) < String(b) ? -1 : String(a) > String(b) ? 1 : 0;

/**
 * Split ids into filters, in a stable order: each chunk stays under both the
 * value cap and the character budget of the `in.(...)` filter it becomes.
 */
export function chunkIds<Id extends FilterId>(ids: readonly Id[], limits: InFilterLimits): Id[][] {
  const separator = limits.separatorChars ?? 1;
  const chunks: Id[][] = [];
  let chunk: Id[] = [];
  let chars = limits.prefix.length;
  for (const id of [...ids].sort(byCodeUnits)) {
    const cost = String(id).length + (chunk.length > 0 ? separator : 0);
    if (chunk.length > 0 && (chunk.length >= limits.maxValues || chars + cost > limits.maxChars)) {
      chunks.push(chunk);
      chunk = [];
      chars = limits.prefix.length;
    }
    chars += String(id).length + (chunk.length > 0 ? separator : 0);
    chunk.push(id);
  }
  if (chunk.length > 0) chunks.push(chunk);
  return chunks;
}

interface ChunkResult<Row, Err> {
  readonly data: readonly Row[] | null;
  readonly error: Err | null;
}

/**
 * Run one PostgREST call per chunk of `ids` - a read or a write - in
 * parallel, and join the rows. If any chunk fails the whole call fails with
 * the first failure in chunk order, so callers keep their one error path.
 */
export async function queryInChunks<Id extends FilterId, Row, Err>(
  ids: readonly Id[],
  column: string,
  query: (chunk: Id[]) => PromiseLike<ChunkResult<Row, Err>>
): Promise<{ data: Row[]; error: Err | null }> {
  const results = await Promise.all(chunkIds(ids, restLimits(column)).map(query));
  const failed = results.find((result) => result.error !== null);
  if (failed) return { data: [], error: failed.error };
  return { data: results.flatMap((result) => [...(result.data ?? [])]), error: null };
}
