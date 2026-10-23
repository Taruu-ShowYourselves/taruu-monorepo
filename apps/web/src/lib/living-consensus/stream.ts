/**
 * The one transport for `vote_options` changes (docs/LIVE_TALLY.md §3.1).
 *
 * A surface opens one stream for the votes it prints: the ids in chunks a
 * realtime filter accepts, on one channel, rebuilt with backoff when it fails
 * at the socket or when the server refuses a filter after SUBSCRIBED (realtime
 * -js drops such a channel for good). The field's activity layer and the live
 * tally both run on it; what each keeps of a change is its own boundary
 * (`toLiveEvent` drops the counts, `toTallyChange` keeps them).
 */

import type { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase/client';
import { chunkIds } from '@/lib/supabase/in-filter';
import { reconnectDelayMs, voteFilter, type RealtimeChange } from './live';
import { LIVE } from './params';

/** Transport health only. */
export type StreamStatus = 'connecting' | 'live' | 'reconnecting';

export interface VoteOptionsStream {
  /** The channel's name, distinct per surface. */
  readonly name: string;
  readonly voteIds: readonly string[];
  /** Every change on the votes' options, as Postgres Changes delivers it. */
  readonly onChange: (change: RealtimeChange) => void;
  readonly onStatus: (status: StreamStatus) => void;
  /**
   * The channel is live: the first time (`resumed` false) and again after
   * every reconnect (true). A reader reads its snapshot back here, so what
   * landed before the subscription or while it was down is not lost.
   */
  readonly onLive?: (resumed: boolean) => void;
}

/** Opens the stream; returns the function that closes it. */
export function openVoteOptionsStream({
  name,
  voteIds,
  onChange,
  onStatus,
  onLive,
}: VoteOptionsStream): () => void {
  const chunks = chunkIds([...voteIds], {
    maxValues: LIVE.filterMaxValues,
    maxChars: LIVE.filterMaxChars,
    prefix: voteFilter([]),
  });
  let disposed = false;
  let channel: RealtimeChannel | null = null;
  let attempt = 0;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;
  let hadConnection = false;

  const connect = () => {
    if (disposed) return;
    onStatus(hadConnection ? 'reconnecting' : 'connecting');
    const next = supabase.channel(name);
    for (const chunk of chunks) {
      next.on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'vote_options', filter: voteFilter(chunk) },
        onChange
      );
    }
    channel = next;

    const fail = () => {
      if (disposed || channel !== next) return;
      onStatus('reconnecting');
      channel = null;
      void supabase.removeChannel(next);
      if (!retryTimer) {
        retryTimer = setTimeout(() => {
          retryTimer = null;
          attempt += 1;
          connect();
        }, reconnectDelayMs(attempt));
      }
    };

    next.on('system', {}, (message: { status?: string; extension?: string }) => {
      if (message.extension !== 'postgres_changes') return;
      if (message.status === 'ok') {
        const resumed = hadConnection || attempt > 0;
        hadConnection = true;
        attempt = 0;
        onStatus('live');
        onLive?.(resumed);
      } else {
        fail();
      }
    });

    next.subscribe((state) => {
      if (state === 'CHANNEL_ERROR' || state === 'TIMED_OUT' || state === 'CLOSED') fail();
    });
  };

  connect();

  return () => {
    disposed = true;
    if (retryTimer) clearTimeout(retryTimer);
    if (channel) void supabase.removeChannel(channel);
  };
}
