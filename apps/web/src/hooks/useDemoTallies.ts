'use client';

/**
 * The demo booth's invented stream (`demo-booth.ts`, docs/LIVE_TALLY.md §5):
 * one invented ballot per tick, into the boxes round, while the demo is
 * asked for. It feeds the same bar the live stream feeds, so the demo shows
 * the booth's own motion; it never touches the ledger. A reader's pause holds
 * it as it holds the record's (`useLivePause`).
 */

import { useEffect, useState } from 'react';
import { DEMO_BOOTH, DEMO_BOOTH_PACE, demoBallotAt } from '@sync/civic/living-consensus/demo-booth';
import { useHeld } from '@/hooks/useLivePause';

const NO_COUNTS: ReadonlyMap<string, number> = new Map();

/** Each invented option's count before the first tick. */
const STARTING = new Map(
  DEMO_BOOTH.flatMap((vote) => vote.options.map((option) => [option.id, option.votes] as const))
);

export function useDemoTallies(enabled: boolean): ReadonlyMap<string, number> {
  const [counts, setCounts] = useState<ReadonlyMap<string, number>>(NO_COUNTS);

  useEffect(() => {
    if (!enabled) return;
    let tick = 0;
    const timer = setInterval(() => {
      const { optionId } = demoBallotAt(tick);
      tick += 1;
      setCounts((held) => {
        const next = new Map(held);
        next.set(optionId, (held.get(optionId) ?? STARTING.get(optionId) ?? 0) + 1);
        return next;
      });
    }, DEMO_BOOTH_PACE.tickMs);
    return () => {
      clearInterval(timer);
      setCounts(NO_COUNTS);
    };
  }, [enabled]);

  return useHeld(counts, enabled);
}
