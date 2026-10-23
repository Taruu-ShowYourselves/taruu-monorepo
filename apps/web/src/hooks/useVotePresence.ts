'use client';

/**
 * How many pages have a vote open now (docs/LIVE_TALLY.md §3.2), over a
 * Realtime Presence channel per vote.
 *
 * It counts open pages, not people. Only the vote's own page joins, with one
 * random key per tab, no user id and no location, and only while the tab is
 * visible: it untracks when hidden and on leaving, so a background tab does
 * not count. No other surface listens: Presence tells every subscriber of a
 * channel of every join and leave, so an audience listening elsewhere would
 * multiply each vote page's joins against the plan's presence quota.
 *
 * The count holds while the reader pauses what is live (`useLivePause`).
 * The Supabase client loads after hydration, as the live tallies' does.
 */

import { useEffect, useState } from 'react';
import { useHeld } from '@/hooks/useLivePause';

/** The presence channel of one vote. */
export const presenceTopic = (voteId: string) => `vote:${voteId}`;

/**
 * Open pages on `voteId` now, this one among them; null until the channel
 * has synced, or with no vote.
 */
export function useVotePresence(voteId: string | null) {
  const [count, setCount] = useState<number | null>(null);

  useEffect(() => {
    if (!voteId) return;
    let disposed = false;
    let leave: (() => void) | null = null;

    void import('@/lib/supabase/client').then(({ supabase }) => {
      if (disposed) return;
      const channel = supabase.channel(presenceTopic(voteId), {
        config: { presence: { key: crypto.randomUUID() } },
      });
      let tracked = false;

      const follow = () => {
        const visible = document.visibilityState === 'visible';
        if (visible && !tracked) {
          tracked = true;
          void channel.track({});
        } else if (!visible && tracked) {
          tracked = false;
          void channel.untrack();
        }
      };

      channel.on('presence', { event: 'sync' }, () => {
        setCount(Object.keys(channel.presenceState()).length);
      });
      channel.subscribe((state) => {
        if (state === 'SUBSCRIBED') follow();
      });
      document.addEventListener('visibilitychange', follow);

      leave = () => {
        document.removeEventListener('visibilitychange', follow);
        void supabase.removeChannel(channel);
      };
    });

    return () => {
      disposed = true;
      leave?.();
      setCount(null);
    };
  }, [voteId]);

  return useHeld(count, voteId);
}
