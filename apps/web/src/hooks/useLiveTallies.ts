'use client';

/**
 * Live vote tallies over Supabase Realtime (docs/LIVE_TALLY.md §3.1).
 *
 * One stream for the votes a surface prints (`openVoteOptionsStream`). Each
 * time it goes live, the first time and after every reconnect, the counts are
 * read back from `vote_options` (public for open votes under RLS) and
 * reconciled with what the stream delivered meanwhile: a counter only rises
 * while its vote is open, so the larger count per option is the true one in
 * either order. A ballot that lands between the page's read and the
 * subscription is never lost, and no polling runs. After a reconnect the
 * surface is also told to re-read its votes (`onMembership`): an option
 * written while the stream was down reaches no count.
 *
 * While the reader pauses what is live (`useLivePause`), the counts hold as
 * they stood; the stream keeps arriving underneath.
 *
 * The stream and the Supabase client load after hydration, never with the
 * page: their module pulls all of @supabase/supabase-js, which the opening
 * must not carry in its first bundle (see `hooks/index.ts`).
 */

import { useEffect, useRef, useState } from 'react';
import { reconcileCounts, toTallyChange } from '@sync/civic/living-consensus/tally';
import { useHeld } from '@/hooks/useLivePause';
import type { StreamStatus } from '@/lib/living-consensus/stream';
import { queryInChunks } from '@/lib/supabase/in-filter';

export type TallyStatus = 'off' | StreamStatus;

export interface LiveTallies {
  /** optionId → the latest count the stream or a read-back has seen. */
  readonly counts: ReadonlyMap<string, number>;
  readonly status: TallyStatus;
}

interface LiveTalliesOptions {
  /**
   * The surface's name, in the stream's channel: two surfaces that print the
   * same votes each hold their own channel (`openVoteOptionsStream`).
   */
  readonly surface?: string;
  /**
   * These votes' option sets changed, or may have while the stream was down:
   * the surface re-reads them. No bar moves for it.
   */
  readonly onMembership?: (voteIds: readonly string[]) => void;
}

const NO_COUNTS: ReadonlyMap<string, number> = new Map();

type Client = (typeof import('@/lib/supabase/client'))['supabase'];

async function readCounts(supabase: Client, voteIds: readonly string[]) {
  const { data, error } = await queryInChunks(voteIds, 'vote_id', (chunk) =>
    supabase.from('vote_options').select('id, votes').in('vote_id', chunk)
  );
  if (error) return null;
  return data.map((row) => [row.id, row.votes ?? 0] as const);
}

export function useLiveTallies(
  voteIds: readonly string[],
  { surface = 'tallies', onMembership }: LiveTalliesOptions = {}
): LiveTallies {
  const [counts, setCounts] = useState<ReadonlyMap<string, number>>(NO_COUNTS);
  const [status, setStatus] = useState<TallyStatus>('off');
  const membershipRef = useRef(onMembership);
  useEffect(() => {
    membershipRef.current = onMembership;
  }, [onMembership]);

  // Re-subscribe only when the set of votes changes, not on every render.
  const idsKey = [...voteIds].sort().join(',');

  useEffect(() => {
    if (!idsKey) {
      setStatus('off');
      return;
    }
    const ids = idsKey.split(',');
    let disposed = false;
    let close: (() => void) | null = null;
    const merge = (incoming: Iterable<readonly [string, number]>) =>
      setCounts((held) => reconcileCounts(held, incoming));

    void Promise.all([
      import('@/lib/living-consensus/stream'),
      import('@/lib/supabase/client'),
    ]).then(([{ openVoteOptionsStream }, { supabase }]) => {
      if (disposed) return;
      close = openVoteOptionsStream({
        name: `${surface}:${idsKey.length}:${idsKey.slice(0, 40)}`,
        voteIds: ids,
        onChange: (payload) => {
          const change = toTallyChange(payload);
          if (!change) return;
          if (change.kind === 'count') merge([[change.optionId, change.votes]]);
          else membershipRef.current?.([change.voteId]);
        },
        onStatus: setStatus,
        onLive: (resumed) => {
          if (resumed) membershipRef.current?.(ids);
          void readCounts(supabase, ids).then((rows) => {
            // A failed read-back keeps what the stream holds; the next one retries.
            if (!disposed && rows) merge(rows);
          });
        },
      });
    });

    return () => {
      disposed = true;
      close?.();
      setCounts(NO_COUNTS);
    };
  }, [idsKey, surface]);

  return { counts: useHeld(counts, idsKey), status };
}
