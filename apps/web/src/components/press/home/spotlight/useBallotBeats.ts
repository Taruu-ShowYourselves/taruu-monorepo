'use client';

import { useEffect, useRef, useState } from 'react';
import { useLivePause } from '@/hooks/useLivePause';
import type { BoothBox } from '@/lib/home-bento';

/** Each printed vote's beat: how many ballots the reader saw land on it. */
export type BallotBeats = ReadonlyMap<string, number>;

const NONE: BallotBeats = new Map();

/**
 * The ballots the reader saw land (docs/HOME_SPOTLIGHT.md §3.8): a vote
 * whose answer count rose between two printed frames gets one beat, which
 * its card prints as one pulse. The pulse is the event, so three frames
 * print none:
 *   - the first paint, and a vote the frame had not printed before;
 *   - a frame the pause releases (a held batch is not an event the reader
 *     saw happen);
 *   - any frame while `moving` is false (reduced motion, the wire print).
 */
export function useBallotBeats(boxes: readonly BoothBox[], moving: boolean): BallotBeats {
  const { paused } = useLivePause();
  const seen = useRef<ReadonlyMap<string, number> | null>(null);
  const held = useRef(paused);
  const [beats, setBeats] = useState<BallotBeats>(NONE);

  useEffect(() => {
    const totals = new Map(boxes.map(({ vote, tally }) => [vote.id, tally.total]));
    const before = seen.current;
    const released = held.current && !paused;
    seen.current = totals;
    held.current = paused;
    if (before === null || released || paused || !moving) return;
    const landed = [...totals].filter(([id, total]) => total > (before.get(id) ?? total));
    if (landed.length === 0) return;
    setBeats((current) =>
      landed.reduce((next, [id]) => new Map(next).set(id, (next.get(id) ?? 0) + 1), current)
    );
  }, [boxes, paused, moving]);

  return beats;
}
