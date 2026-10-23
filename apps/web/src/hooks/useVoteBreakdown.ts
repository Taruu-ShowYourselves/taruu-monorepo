'use client';

import { useEffect, useState } from 'react';
import { isBreakdownReading, type BreakdownReading } from '@sync/civic/living-consensus/breakdown';
import { RECORD_READ } from '@/lib/living-consensus/params';

/** A vote's breakdown as the page holds it. */
export type BreakdownState =
  /** Not read yet: nothing prints. */
  | { readonly status: 'loading' }
  | { readonly status: 'ready'; readonly reading: BreakdownReading }
  /** The read failed, or what came back is not a reading: printed as a failed read. */
  | { readonly status: 'failed' }
  /** The vote has no public breakdown (not found): nothing prints. */
  | { readonly status: 'absent' };

const LOADING: BreakdownState = { status: 'loading' };
const FAILED: BreakdownState = { status: 'failed' };
const ABSENT: BreakdownState = { status: 'absent' };

const CADENCE_MS = RECORD_READ.breakdownSeconds * 1000;

/** What one response says, checked before anything of it is kept. */
async function stateOf(response: Response): Promise<BreakdownState> {
  if (response.status === 404) return ABSENT;
  if (!response.ok) return FAILED;
  const body: unknown = await response.json();
  return isBreakdownReading(body) ? { status: 'ready', reading: body } : FAILED;
}

/**
 * A vote's breakdown as the server sends it (docs/LIVE_TALLY.md §4.4): read
 * when the vote opens and again whenever `revision` changes (the vote's
 * options were read again), then on the release job's cadence while the page
 * is visible, and at once when it comes back overdue. One read at a time; a
 * read for a vote the page has left is dropped. The latest reading stands
 * while the next is read. Reads go on under the visit's pause: the page holds
 * what it prints, so a resume prints the latest.
 */
export function useVoteBreakdown(voteId: string | null, revision: string): BreakdownState {
  const [held, setHeld] = useState<{ voteId: string | null; state: BreakdownState }>({
    voteId: null,
    state: LOADING,
  });

  useEffect(() => {
    if (!voteId) return;
    let reading: AbortController | null = null;
    let readAt = 0;

    const read = () => {
      if (reading) return;
      const mine = new AbortController();
      reading = mine;
      // Stamped as it starts, so the next tick of the cadence finds it due.
      readAt = Date.now();
      fetch(`/api/votes/${voteId}/breakdown`, { signal: mine.signal, cache: 'no-store' })
        .then(stateOf)
        .catch(() => FAILED)
        .then((state) => {
          if (!mine.signal.aborted) setHeld({ voteId, state });
        })
        .finally(() => {
          if (reading === mine) reading = null;
        });
    };
    const readIfDue = () => {
      if (document.visibilityState === 'visible' && Date.now() - readAt >= CADENCE_MS) read();
    };

    read();
    const timer = window.setInterval(readIfDue, CADENCE_MS);
    document.addEventListener('visibilitychange', readIfDue);
    return () => {
      reading?.abort();
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', readIfDue);
    };
  }, [voteId, revision]);

  return held.voteId === voteId ? held.state : LOADING;
}
