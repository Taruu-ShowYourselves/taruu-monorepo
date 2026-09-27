'use client';

import { useCallback, useSyncExternalStore } from 'react';

/**
 * Whether a media query matches now, following it as it changes (a rotation,
 * a resized window). False on the server and while hydrating, so the markup
 * matches; the live value follows at once.
 */
export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const list = window.matchMedia(query);
      list.addEventListener('change', onChange);
      return () => list.removeEventListener('change', onChange);
    },
    [query]
  );
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => false
  );
}
