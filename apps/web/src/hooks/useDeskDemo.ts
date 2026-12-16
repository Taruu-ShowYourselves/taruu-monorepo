'use client';

/**
 * The desk's invented clock (docs/HOME_VOTE_DESK.md §5): one tick per beat
 * while the tab is visible, held while it is hidden, and set to now on
 * mount and on every return. Counts are a pure function of the tick
 * (`deskOptionsAt`), so a return never rewinds them; the arrivals are the
 * ticks' own answers, newest first.
 */
import { useEffect, useState } from 'react';
import {
  DEMO_DESK_PACE,
  deskArrivalAt,
  deskTickAt,
  type DeskArrival,
} from '@sync/civic/living-consensus/demo-desk';

/** Arrivals kept by default: enough that a quieter scope's feed still fills after filtering. */
const ARRIVALS_KEPT = 40;

export interface DeskDemoState {
  readonly tick: number;
  /** Newest first. */
  readonly arrivals: readonly DeskArrival[];
}

const at = (tick: number, kept: number): DeskDemoState => ({
  tick,
  arrivals: Array.from({ length: kept }, (_, back) => deskArrivalAt(tick - back)),
});

const step =
  (kept: number) =>
  (state: DeskDemoState): DeskDemoState => ({
    tick: state.tick + 1,
    arrivals: [deskArrivalAt(state.tick + 1), ...state.arrivals].slice(0, kept),
  });

/**
 * The clock from `startTick`, while `enabled`, keeping the `kept` newest
 * arrivals: a surface that prints the arrivals of a few ballots only keeps
 * more, so its feed still fills.
 */
export function useDeskDemo(
  startTick: number,
  enabled: boolean,
  kept: number = ARRIVALS_KEPT
): DeskDemoState {
  const [state, setState] = useState<DeskDemoState>(() => at(startTick, kept));

  useEffect(() => {
    if (!enabled) return undefined;
    let timer: number | undefined;
    const start = () => {
      setState((current) => at(Math.max(current.tick, deskTickAt(Date.now())), kept));
      timer = window.setInterval(() => {
        setState(step(kept));
      }, DEMO_DESK_PACE.tickMs);
    };
    const stop = () => {
      window.clearInterval(timer);
      timer = undefined;
    };
    const onVisibility = () => {
      if (document.visibilityState !== 'visible') stop();
      else if (timer === undefined) start();
    };
    if (document.visibilityState === 'visible') start();
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      stop();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [enabled, kept]);

  return state;
}
