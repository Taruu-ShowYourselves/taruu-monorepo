/**
 * Live civic activity (spec §17), reduced to what the field may know.
 *
 * The only realtime feed is the `vote_options` change stream, which carries
 * ballot counts. This module is the boundary: a change becomes a neutral
 * event naming the vote it touched - that something happened, never what
 * was chosen - and every count is dropped here, before anything downstream
 * can see it.
 */

import { LIVE } from './params';

export type CivicLiveEvent =
  /** Recent activity on a proposal: a ballot cast or changed. Not proof of a new voter. */
  | { readonly type: 'activity'; readonly voteId: string }
  /** A proposal's option set was created: the scene's membership may have changed. */
  | { readonly type: 'topology'; readonly voteId: string };

export interface RealtimeChange {
  readonly eventType: string;
  readonly new: unknown;
}

export function toLiveEvent(change: RealtimeChange): CivicLiveEvent | null {
  const row = change.new;
  if (typeof row !== 'object' || row === null) return null;
  const voteId = (row as { vote_id?: unknown }).vote_id;
  if (typeof voteId !== 'string' || voteId.length === 0) return null;
  if (change.eventType === 'INSERT') return { type: 'topology', voteId };
  if (change.eventType === 'UPDATE') return { type: 'activity', voteId };
  return null;
}

/** Per-key activity in [0, 1]: stamped by events, decaying on a half-life. */
export interface ActivityLevel {
  readonly level: number;
  readonly at: number;
}

export type ActivityMap<K extends string> = ReadonlyMap<K, ActivityLevel>;

export function levelAt(entry: ActivityLevel | undefined, now: number): number {
  if (!entry) return 0;
  const elapsed = Math.max(0, now - entry.at);
  const level = entry.level * 0.5 ** (elapsed / LIVE.activityHalfLifeMs);
  return level < LIVE.activityFloor ? 0 : level;
}

/** Record one event on a key: its level jumps to full, whatever it was. */
export function bump<K extends string>(map: ActivityMap<K>, key: K, now: number): ActivityMap<K> {
  const next = new Map(map);
  next.set(key, { level: 1, at: now });
  return next;
}

/** Levels at `now` for every key still visibly active; faded keys are dropped. */
export function snapshot<K extends string>(map: ActivityMap<K>, now: number): Map<K, number> {
  const out = new Map<K, number>();
  for (const [key, entry] of map) {
    const level = levelAt(entry, now);
    if (level > 0) out.set(key, level);
  }
  return out;
}

/**
 * When the scene may next be re-read after a structural signal at `signalAt`:
 * after a quiet debounce, and never inside the edge-cache window of the last
 * read (a sooner read would only return the same cached payload).
 */
export function nextRefetchAt(signalAt: number, lastFetchAt: number): number {
  return Math.max(signalAt + LIVE.refetchDebounceMs, lastFetchAt + LIVE.refetchMinIntervalMs);
}

/**
 * Split ids into realtime filters, in a stable order: each chunk stays under
 * both the value cap and the character budget of the `in.(...)` filter it
 * becomes (`prefix` is everything around the list, e.g. `vote_id=in.()`).
 */
export function chunkIds(
  ids: readonly string[],
  limits: {
    readonly maxValues: number;
    readonly maxChars: number;
    readonly prefix: string;
  }
): string[][] {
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

/** The realtime filter for one chunk of vote ids. */
export const voteFilter = (ids: readonly string[]) => `vote_id=in.(${ids.join(',')})`;

/** Wait before reconnect attempt `attempt` (0-based): doubling, capped. */
export function reconnectDelayMs(
  attempt: number,
  { baseMs, maxMs }: { baseMs: number; maxMs: number } = {
    baseMs: LIVE.reconnectBaseMs,
    maxMs: LIVE.reconnectMaxMs,
  }
): number {
  return Math.min(maxMs, baseMs * 2 ** Math.max(0, attempt));
}
