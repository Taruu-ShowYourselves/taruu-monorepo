'use client';

import { useEffect, useState } from 'react';

/**
 * True once the client has mounted. The cart is a persisted store that
 * rehydrates from localStorage on the client, so the server always renders
 * it empty; anything that prints the live cart waits for this flag and shows
 * its loading state until then, so the first client render matches the
 * server's.
 */
export function useHydrated(): boolean {
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => {
    setHydrated(true);
  }, []);
  return hydrated;
}
