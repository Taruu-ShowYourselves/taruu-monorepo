'use client';

import { useEffect, useState, type RefObject } from 'react';

/** One viewport, as an observer's margin: "within a viewport of view". */
const ONE_VIEWPORT = '100% 0px';

/**
 * True once `target` comes within one viewport of view, and from then on: a
 * part that reads what it prints only when a reader is about to reach it
 * (docs/HOME_VOTE_DESK.md "The focus stage"). Where the page cannot observe,
 * the part counts as near at once.
 */
export function useNearView(target: RefObject<Element | null>): boolean {
  const [near, setNear] = useState(false);

  useEffect(() => {
    const element = target.current;
    if (near || !element) return undefined;
    if (typeof IntersectionObserver === 'undefined') {
      setNear(true);
      return undefined;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) setNear(true);
      },
      { rootMargin: ONE_VIEWPORT }
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [near, target]);

  return near;
}
