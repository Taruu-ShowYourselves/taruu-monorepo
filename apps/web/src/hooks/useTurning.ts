'use client';

import {
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type RefObject,
  type SetStateAction,
} from 'react';
import { useLivePause } from './useLivePause';
import { useReducedMotion } from './useReducedMotion';

export interface Turning {
  /** The part's own switch as its control shows it: on unless the reader paused it or all is held. */
  readonly playing: boolean;
  /** Everything live is held (the page's pause, `useLivePause`): the part's own switch rests. */
  readonly held: boolean;
  /** It turns now: playing, nothing held, on screen, motion allowed. */
  readonly turning: boolean;
  /** Reduced motion: it never turns and offers no control. */
  readonly calm: boolean;
  readonly setPlaying: Dispatch<SetStateAction<boolean>>;
}

/**
 * True while `target` is on screen. Where the page cannot observe, it counts as on screen, so a
 * part still turns rather than freezing for want of an observer.
 */
function useOnScreen(target: RefObject<Element | null>): boolean {
  const [onScreen, setOnScreen] = useState(false);

  useEffect(() => {
    const element = target.current;
    if (!element) return undefined;
    if (typeof IntersectionObserver === 'undefined') {
      setOnScreen(true);
      return undefined;
    }
    const observer = new IntersectionObserver((entries) =>
      setOnScreen(entries.some((entry) => entry.isIntersecting))
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [target]);

  return onScreen;
}

/**
 * A part whose content takes turns on a timer (docs/UI_DELIGHT.md, "a category's examples take
 * turns"): it turns every `every` ms while it `can` and is on screen, and holds while the reader
 * pauses it (its own control, WCAG 2.2.2), while everything live is held, and always under reduced
 * motion. One rule for every such part, so the page-wide pause holds them all alike.
 */
export function useTurning(
  target: RefObject<Element | null>,
  onTurn: () => void,
  every: number,
  can = true
): Turning {
  const [own, setPlaying] = useState(true);
  const { paused: held } = useLivePause();
  const calm = useReducedMotion();
  const onScreen = useOnScreen(target);
  const turn = useRef(onTurn);
  useEffect(() => {
    turn.current = onTurn;
  });
  const turning = can && own && !held && !calm && onScreen;

  useEffect(() => {
    if (!turning) return undefined;
    const timer = window.setInterval(() => turn.current(), every);
    return () => window.clearInterval(timer);
  }, [turning, every]);

  return { playing: own && !held && !calm, held, turning, calm, setPlaying };
}
