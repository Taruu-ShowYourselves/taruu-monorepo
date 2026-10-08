'use client';

import { useSyncExternalStore } from 'react';
import { useBentoPrint } from './BentoStage';

const REDUCE = '(prefers-reduced-motion: reduce)';

const subscribe = (onChange: () => void): (() => void) => {
  const query = window.matchMedia(REDUCE);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
};

/** The reader's motion preference, read live, so a change mid-visit takes effect at once. */
const prefersReduced = (): boolean => window.matchMedia(REDUCE).matches;

/** On the server, and in the first client render, nothing moves: the page prints finished. */
const serverReduced = (): boolean => true;

/**
 * The kit's one motion gate (docs/SITE_BENTO_LIVE.md §6): motion runs only
 * when the reader has not asked for less of it and the stage prints the
 * design, not the wireframe. Every animated part reads this one answer; when
 * it closes, a running animation is cancelled and its value set final, in
 * place, without remounting.
 */
export function useMotionAllowed(): boolean {
  const preferred = useMotionPreferred();
  const { print } = useBentoPrint();
  return preferred && print === 'design';
}

/**
 * Whether the reader has not asked for less motion, read live, whatever the
 * stage prints. A part whose geometry follows the preference (a scroll story's
 * track) reads this, so the wireframe print draws the same geometry; its
 * animation still answers to `useMotionAllowed`.
 */
export function useMotionPreferred(): boolean {
  return !useSyncExternalStore(subscribe, prefersReduced, serverReduced);
}
