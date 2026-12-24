'use client';

/**
 * The briefing player's clock (docs/HOME_CANVAS_BUILD.md §4.2): where it
 * stands and whether it plays. Each step stands for its reading span
 * (`stepSpanOf`) in loops of the house loop (`MOTION_DURATION.loop`), as the
 * page resolves it, so the reduced-motion set (which zeroes it) never plays by itself:
 * there the player is a stepper the reader moves. Where motion is welcome it
 * starts once, when it first comes into view (the briefing is always in the
 * page, under the desk), and stops at its last step; the reader
 * can pause it, pick a step, or play it again. One timer at a time, never a
 * state per frame.
 */
import { useEffect, useRef, useState, type RefObject } from 'react';
import { durationOf, MOTION_DURATION } from '@/lib/motion-duration';

export type PlayerState = 'playing' | 'paused' | 'done';

/** The share of the player in view when it starts by itself (the board's). */
const IN_VIEW = 0.35;

export interface StepPlayer {
  readonly at: number;
  readonly state: PlayerState;
  /** Whether the page lets it play by itself (motion welcome). */
  readonly canPlay: boolean;
  readonly toggle: () => void;
  readonly pick: (step: number) => void;
}

export function useStepPlayer(
  count: number,
  /** The current step's span, in loops. */
  spanAt: (step: number) => number,
  element: RefObject<HTMLElement | null>
): StepPlayer {
  const [at, setAt] = useState(0);
  const [state, setState] = useState<PlayerState>('paused');
  const [loopMs, setLoopMs] = useState(0);
  /** Set once the reader moves the player: it never starts by itself after that. */
  const touched = useRef(false);
  const last = Math.max(0, count - 1);
  const shown = Math.min(at, last);
  const span = spanAt(shown);

  // The loop token as the page resolves it; where motion is welcome, the
  // player starts once a share of it is in view.
  useEffect(() => {
    const node = element.current;
    if (!node) return undefined;
    const loop = durationOf(node, MOTION_DURATION.loop);
    setLoopMs(loop);
    if (loop <= 0) return undefined;
    if (typeof IntersectionObserver === 'undefined') {
      setState('playing');
      return undefined;
    }
    const watch = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        watch.disconnect();
        setState((now) => (now === 'paused' && !touched.current ? 'playing' : now));
      },
      { threshold: IN_VIEW }
    );
    watch.observe(node);
    return () => {
      watch.disconnect();
    };
  }, [element]);

  useEffect(() => {
    if (state !== 'playing' || loopMs <= 0 || count === 0) return;
    const timer = window.setTimeout(() => {
      if (shown >= last) setState('done');
      else setAt(shown + 1);
    }, loopMs * span);
    return () => {
      window.clearTimeout(timer);
    };
  }, [state, loopMs, shown, last, span, count]);

  return {
    at: shown,
    state,
    canPlay: loopMs > 0,
    toggle: () => {
      touched.current = true;
      if (state === 'playing') {
        setState('paused');
        return;
      }
      if (shown >= last) setAt(0);
      setState('playing');
    },
    pick: (step) => {
      touched.current = true;
      setAt(Math.min(Math.max(0, step), last));
      setState((now) => (now === 'done' ? 'paused' : now));
    },
  };
}
