'use client';

/**
 * The reader's pause on everything live (docs/LIVE_TALLY.md §3, WCAG 2.2.2,
 * Pause, Stop, Hide). One switch for the visit: the stage keeps it
 * (`BentoStage`) and the bar prints it (`LiveToggle`). It is honored where
 * each live value is made, the tallies' stream, the demo's, the viewers'
 * count and the ledger's poll, so a surface that prints them holds without
 * wiring it. A surface whose own reading also refreshes on its own (the
 * booth, the vote's page) holds its printed frame as one. The streams keep
 * arriving underneath; on resume the print takes the latest at once.
 */

import { createContext, useContext, useState } from 'react';

export interface LivePause {
  readonly paused: boolean;
  readonly setPaused: (paused: boolean) => void;
}

/** Outside a stage nothing is paused, and nothing can pause it. */
export const LivePauseContext = createContext<LivePause>({
  paused: false,
  setPaused: () => undefined,
});

export const useLivePause = (): LivePause => useContext(LivePauseContext);

/**
 * A live value as the reader sees it: while paused, the value as it stood
 * when the pause began. `key` names what the value is of (a vote, a set of
 * votes, the demo): a new key is a new surface, the reader's own move, and
 * like a surface that mounts paused it holds what it opened with. The hold
 * is taken in the render the pause or the key changes in, React's pattern
 * for state that follows a change, so no frame prints a value that arrived
 * after the pause.
 */
export function useHeld<T>(value: T, key?: unknown): T {
  const { paused } = useLivePause();
  const [hold, setHold] = useState({ paused, key, value });
  if (hold.paused !== paused || !Object.is(hold.key, key)) setHold({ paused, key, value });
  return paused ? hold.value : value;
}
