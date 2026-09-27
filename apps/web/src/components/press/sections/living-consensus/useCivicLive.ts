'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase/client';
import { chunkIds } from '@/lib/supabase/in-filter';
import {
  bump,
  reconnectDelayMs,
  snapshot,
  toLiveEvent,
  voteFilter,
  type ActivityMap,
} from '@/lib/living-consensus/live';
import { LIVE } from '@/lib/living-consensus/params';

/** Transport health only; how fresh the scene is, is the refresh scheduler's business. */
export type LiveStatus = 'off' | 'connecting' | 'live' | 'reconnecting';

/** One shared empty map: an idle field re-renders nothing. */
const EMPTY_ACTIVITY: ReadonlyMap<never, number> = new Map<never, number>();

interface CivicLiveOptions<K extends string> {
  /** The scene's vote ids; the subscription follows them. */
  readonly voteIds: readonly string[];
  /** What a vote's activity pulses: its region on the field, itself on the front page. */
  readonly regionOf: (voteId: string) => K | null;
  /** Ask for the scene to be re-read (the caller schedules and de-duplicates). */
  readonly requestRefresh: () => void;
  /** Off while the flag is off, the field is offscreen, hidden or inactive. */
  readonly enabled: boolean;
}


/**
 * The field's recent-activity layer (spec §17). Subscribes to the existing
 * `vote_options` change stream for the scene's own votes - one channel, the
 * ids in chunks a realtime filter accepts - and reduces every change at
 * `toLiveEvent` to "something happened on this vote". Activity pulses its
 * region at no more than 4 Hz and never touches size, order or place. A
 * channel that drops is recreated with backoff, and the scene is re-read once
 * it is back, so nothing missed while offline stays missing.
 */
export function useCivicLive<K extends string>({
  voteIds,
  regionOf,
  requestRefresh,
  enabled,
}: CivicLiveOptions<K>) {
  const [status, setStatus] = useState<LiveStatus>('off');
  const [activity, setActivity] = useState<ReadonlyMap<K, number>>(EMPTY_ACTIVITY);
  /** Every change received, scene or not - the debug overlay's event rate. */
  const counters = useRef({ events: 0, since: Date.now(), lastEventAt: 0 });

  const regionOfRef = useRef(regionOf);
  const refreshRef = useRef(requestRefresh);
  useEffect(() => {
    regionOfRef.current = regionOf;
    refreshRef.current = requestRefresh;
  }, [regionOf, requestRefresh]);

  // Re-subscribe only when the set of votes changes, not on every render.
  const idsKey = [...voteIds].sort().join(',');

  useEffect(() => {
    if (!enabled || !idsKey) {
      setStatus('off');
      return;
    }
    const chunks = chunkIds(idsKey.split(','), {
      maxValues: LIVE.filterMaxValues,
      maxChars: LIVE.filterMaxChars,
      prefix: voteFilter([]),
    });
    let disposed = false;
    let channel: RealtimeChannel | null = null;
    let attempt = 0;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let frameTimer: ReturnType<typeof setInterval> | null = null;
    let levels: ActivityMap<K> = new Map();
    let hadConnection = false;

    const publish = () => {
      const current = snapshot(levels, Date.now());
      setActivity(current.size > 0 ? current : EMPTY_ACTIVITY);
      if (current.size === 0 && frameTimer) {
        clearInterval(frameTimer);
        frameTimer = null;
        levels = new Map();
      }
    };

    const onChange = (payload: { eventType: string; new: unknown }) => {
      counters.current.events += 1;
      counters.current.lastEventAt = Date.now();
      const event = toLiveEvent(payload);
      if (!event) return;
      const region = regionOfRef.current(event.voteId);
      if (!region) return;
      levels = bump(levels, region, Date.now());
      if (!frameTimer) {
        publish();
        frameTimer = setInterval(publish, LIVE.activityFrameMs);
      }
    };

    const connect = () => {
      if (disposed) return;
      setStatus(hadConnection ? 'reconnecting' : 'connecting');
      const next = supabase.channel(`civic-scene:${idsKey.length}:${idsKey.slice(0, 40)}`);
      for (const chunk of chunks) {
        next.on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'vote_options',
            filter: voteFilter(chunk),
          },
          onChange
        );
      }
      channel = next;

      // A channel that fails - at the socket, or a filter the server refuses
      // after SUBSCRIBED - is dropped for good by realtime-js; build a new one.
      const fail = () => {
        if (disposed || channel !== next) return;
        setStatus('reconnecting');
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
          setStatus('live');
          // Whatever happened while the socket was down is read back now.
          if (hadConnection || attempt > 0) refreshRef.current();
          hadConnection = true;
          attempt = 0;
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
      if (frameTimer) clearInterval(frameTimer);
      setActivity(EMPTY_ACTIVITY);
      if (channel) void supabase.removeChannel(channel);
    };
  }, [enabled, idsKey]);

  const metrics = useCallback(() => ({ ...counters.current }), []);

  return { status, activity, metrics };
}
