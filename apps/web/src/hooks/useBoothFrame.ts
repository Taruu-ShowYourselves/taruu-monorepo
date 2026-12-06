'use client';

import { useMemo, useSyncExternalStore } from 'react';
import { useRouter } from 'next/navigation';
import { TIME_UNIT_MS } from '@sync/civic/living-consensus/civic-format';
import { DEMO_BOOTH } from '@sync/civic/living-consensus/demo-booth';
import { tallyOf } from '@sync/civic/living-consensus/tally';
import { useDemoRequested } from '@/hooks/useDemoRequested';
import { useDemoTallies } from '@/hooks/useDemoTallies';
import { useHeld } from '@/hooks/useLivePause';
import { useLiveTallies, type TallyStatus } from '@/hooks/useLiveTallies';
import type { BoothBox, BoothVote } from '@/lib/home-bento';

const MINUTE_MS = TIME_UNIT_MS.minute;
const onMinute = (tick: () => void): (() => void) => {
  const id = setInterval(tick, MINUTE_MS);
  return () => clearInterval(id);
};
/** The current minute, so the snapshot holds still between ticks. */
const thisMinute = (): number => Math.floor(Date.now() / MINUTE_MS) * MINUTE_MS;
/** The server and the first paint print no time left rather than a wrong one. */
const noClock = (): null => null;

/** The demo's invented votes, their windows set from the moment they are printed. */
const demoBoothAt = (now: number): BoothVote[] =>
  DEMO_BOOTH.map((vote) => ({
    id: vote.id,
    title: vote.title,
    place: vote.place,
    endDate: new Date(now + vote.daysLeft * TIME_UNIT_MS.day).toISOString(),
    openedAt: new Date(now - vote.hoursOpen * TIME_UNIT_MS.hour).toISOString(),
    reopenedAt: null,
    options: vote.options,
  }));

/** What a surface of open votes prints in one held frame. */
export interface BoothFrame {
  readonly boxes: readonly BoothBox[];
  /** The current minute; null on the server and the first paint. */
  readonly now: number | null;
  /**
   * The tally stream as the reader is told of it: `live` while connected
   * (the demo's invented stream always is), `reconnecting` while it is not,
   * `off` before it opens or with no vote to stream.
   */
  readonly stream: TallyStatus;
}

/**
 * The live core of every surface that prints open votes (docs/LIVE_TALLY.md
 * §3, §5; docs/HOME_SPOTLIGHT.md §3.4): one stream for every vote it
 * prints, so each answer moves the moment a ballot lands; an option set that
 * changes re-reads the page; a dropped connection is said. While the reader
 * pauses what is live, the surface prints one held frame (its votes, their
 * tallies, the clock, the stream's status and whatever the surface holds
 * with them in `extra`), so a re-read that lands after the pause moves
 * nothing either.
 *
 * `?demo=1` swaps in the demo booth (`demo-booth.ts`): invented votes fed
 * by an invented stream. The record is never mixed into it, and it never
 * reaches the record. Leaving or entering the demo is the reader's own
 * move: a new frame.
 */
export function useBoothFrame<Extra extends object>(
  votes: readonly BoothVote[],
  extra: Extra
): { readonly frame: BoothFrame & Extra; readonly demo: boolean } {
  const router = useRouter();
  const demo = useDemoRequested();
  const now = useSyncExternalStore(onMinute, thisMinute, noClock);
  const shown = useMemo(
    () => (demo ? (now === null ? [] : demoBoothAt(now)) : votes),
    [demo, now, votes]
  );
  const liveIds = useMemo(() => (demo ? [] : votes.map((vote) => vote.id)), [demo, votes]);
  const live = useLiveTallies(liveIds, { onMembership: () => router.refresh() });
  const invented = useDemoTallies(demo);
  const counts = demo ? invented : live.counts;
  const boxes = useMemo(
    () => shown.map((vote) => ({ vote, tally: tallyOf(vote.options, counts) })),
    [shown, counts]
  );
  const frame = useHeld(
    { ...extra, boxes, now, stream: demo ? ('live' as const) : live.status },
    demo
  );
  return { frame, demo };
}
