'use client';

import { useEffect, useState } from 'react';
import { parseMark } from '@/lib/living-consensus/since';

const keyOf = (town: string) => `taruu.seen.${town}`;

function read(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

/**
 * The resident's last-visit mark for one town (docs/CIVIC_VOTES_SECTION.md,
 * V9). Read once after hydration - the server knows no mark, so its render is
 * a first visit - and then frozen for the visit, whatever other tabs write.
 * Saved when the page is hidden, as the time of the data shown (`cutoff`) and
 * never lowered, so a missed save repeats news and never skips it. Storage
 * that throws or is absent reads as a first visit.
 */
export function useVisitMark(town: string, cutoff: number): number | null {
  const [mark, setMark] = useState<number | null>(null);
  useEffect(() => {
    const key = keyOf(town);
    setMark(parseMark(read(key), cutoff));
    const save = () => {
      const stored = parseMark(read(key), Number.POSITIVE_INFINITY) ?? 0;
      try {
        window.localStorage.setItem(key, String(Math.max(stored, cutoff)));
      } catch {
        // Unavailable storage: the next visit reads as a first one.
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') save();
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', save);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', save);
    };
  }, [town, cutoff]);
  return mark;
}
