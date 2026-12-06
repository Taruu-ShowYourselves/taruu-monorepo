'use client';

import { useMemo } from 'react';
import { DEMO_BOOTH, demoReadingAt } from '@sync/civic/living-consensus/demo-booth';
import type { TallyOption } from '@sync/civic/living-consensus/tally';
import { useBreakdownFrame, type BreakdownPrint } from '@/components/press/bento/BreakdownTabs';
import { useVoteBreakdown, type BreakdownState } from '@/hooks/useVoteBreakdown';
import type { BoothBox } from '@/lib/home-bento';

const UNREAD: BreakdownState = { status: 'loading' };
const NO_OPTIONS: readonly TallyOption[] = [];

interface CutsSource {
  /** The spotlight's vote; null with none printed. */
  readonly lead: BoothBox | null;
  /** The vote the spotlight has settled on (`useSettled`); null while it moves. */
  readonly settled: string | null;
  /** The floor the server read; null while the questions are closed (§3.3). */
  readonly floor: number | null;
  readonly demo: boolean;
}

/**
 * The spotlight's population cuts (docs/HOME_SPOTLIGHT.md §3.9), as one held
 * frame (`useBreakdownFrame`, the vote page's own):
 *   - for the spotlight's vote only, never the cascade's;
 *   - once the spotlight has settled on it, so arrowing reads nothing;
 *   - on the record, only with a floor from the server (no request at all
 *     while the questions are closed) and an answer count at the floor,
 *     then on the release job's cadence (`useVoteBreakdown`);
 *   - on the demo, the invented reading of the invented tally
 *     (`demoReadingAt`): no request, and never the record's.
 */
export function useSpotlightCuts({ lead, settled, floor, demo }: CutsSource): BreakdownPrint {
  const here = lead !== null && settled === lead.vote.id ? lead : null;
  const recordRead =
    !demo && here !== null && floor !== null && here.tally.total >= floor ? here.vote.id : null;
  const revision = here?.vote.options.map((option) => option.id).join(',') ?? '';
  const record = useVoteBreakdown(recordRead, revision);
  const invented = useMemo((): BreakdownState => {
    const vote = demo && here ? DEMO_BOOTH.find((item) => item.id === here.vote.id) : undefined;
    return vote && here ? { status: 'ready', reading: demoReadingAt(vote, here.tally) } : UNREAD;
  }, [demo, here]);
  const state = demo ? invented : recordRead === null ? UNREAD : record;
  return useBreakdownFrame(lead?.vote.id ?? '', state, lead?.vote.options ?? NO_OPTIONS);
}
