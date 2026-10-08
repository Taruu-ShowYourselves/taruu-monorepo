'use client';

import { useEffect, useState } from 'react';

/**
 * True once the client has mounted. The server render, and the client's first
 * render that must match it, see false. Two kinds of island read it: one that
 * prints client-only state (the cart rehydrates from localStorage, so the
 * server always renders it empty) waits for it before printing that state;
 * one whose controls only answer once hydrated (the desk's tabs) marks itself
 * `aria-busy` until then, so assistive technology and the acceptance both
 * know when a press will land.
 */
export function useHydrated(): boolean {
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => {
    setHydrated(true);
  }, []);
  return hydrated;
}
