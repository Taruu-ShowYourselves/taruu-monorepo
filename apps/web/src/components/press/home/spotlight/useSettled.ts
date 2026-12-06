'use client';

import { useEffect, useState } from 'react';

/**
 * `value` once it has stood still for `ms`; null while it is still moving.
 * The first value stands at once: the page opening on a vote is not a move.
 * The spotlight reads the cuts only for the vote it settles on, so a reader
 * arrowing through the set reads nothing on the way (docs/HOME_SPOTLIGHT.md
 * §3.9).
 */
export function useSettled<T>(value: T, ms: number): T | null {
  const [settled, setSettled] = useState(value);
  const still = Object.is(settled, value);

  useEffect(() => {
    if (still) return;
    const timer = window.setTimeout(() => setSettled(value), ms);
    return () => window.clearTimeout(timer);
  }, [value, ms, still]);

  return still ? value : null;
}
