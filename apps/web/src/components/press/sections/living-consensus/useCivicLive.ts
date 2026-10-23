'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { bump, snapshot, toLiveEvent, type ActivityMap } from '@/lib/living-consensus/live';
import { LIVE } from '@/lib/living-consensus/params';
import { openVoteOptionsStream, type StreamStatus } from '@/lib/living-consensus/stream';

/** Transport health only; how fresh the scene is, is the refresh scheduler's business. */
export type LiveStatus = 'off' | StreamStatus;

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
 * region at no more than 4 Hz and never touches size, order or place. The
 * channel is the shared stream (`openVoteOptionsStream`): a channel that
 * drops is recreated with backoff, and the scene is re-read once it is back,
 * so nothing missed while offline stays missing.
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
    let frameTimer: ReturnType<typeof setInterval> | null = null;
    let levels: ActivityMap<K> = new Map();

    const publish = () => {
      const current = snapshot(levels, Date.now());
      setActivity(current.size > 0 ? current : EMPTY_ACTIVITY);
      if (current.size === 0 && frameTimer) {
        clearInterval(frameTimer);
        frameTimer = null;
        levels = new Map();
      }
    };

    const close = openVoteOptionsStream({
      name: `civic-scene:${idsKey.length}:${idsKey.slice(0, 40)}`,
      voteIds: idsKey.split(','),
      onChange: (payload) => {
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
      },
      onStatus: setStatus,
      // Whatever happened while the socket was down is read back now.
      onLive: (resumed) => {
        if (resumed) refreshRef.current();
      },
    });

    return () => {
      close();
      if (frameTimer) clearInterval(frameTimer);
      setActivity(EMPTY_ACTIVITY);
    };
  }, [enabled, idsKey]);

  const metrics = useCallback(() => ({ ...counters.current }), []);

  return { status, activity, metrics };
}
