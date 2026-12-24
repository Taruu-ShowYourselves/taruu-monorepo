'use client';

import { useCallback, type Dispatch, type RefObject, type SetStateAction } from 'react';
import type { CivicCategory } from '@sync/shared';
import { useTurning } from '@/hooks/useTurning';
import { CYCLE_MS, nextQuoted } from './example-cycle';

export interface ExampleCycle {
  /** The cycle's control as it shows: on unless the reader paused it or everything live is held. */
  readonly playing: boolean;
  /** Everything live is held: the cycle's own control rests until the page resumes. */
  readonly held: boolean;
  /** It is turning now: the panel holds still for no announcement. */
  readonly cycling: boolean;
  readonly setPlaying: Dispatch<SetStateAction<boolean>>;
}

/**
 * The examples' cycle (board `Listen-B`): while the phrases are shown and the stage is on screen,
 * the categories with examples take the panel in turn, one every `CYCLE_MS`, until the reader
 * pauses it, picks a phrase or pauses everything live (`useTurning`). A timer, never the scroll.
 * Under reduced motion it does not run (the stylesheet hides its control), and the chosen
 * category's examples stay listed.
 */
export function useExampleCycle(
  stage: RefObject<Element | null>,
  quoted: readonly CivicCategory[],
  shown: boolean,
  setCategory: Dispatch<SetStateAction<CivicCategory | null>>
): ExampleCycle {
  const next = useCallback(
    () => setCategory((current) => nextQuoted(quoted, current)),
    [quoted, setCategory]
  );
  const turn = useTurning(stage, next, CYCLE_MS, shown && quoted.length > 1);
  return {
    playing: turn.playing,
    held: turn.held,
    cycling: turn.turning,
    setPlaying: turn.setPlaying,
  };
}
