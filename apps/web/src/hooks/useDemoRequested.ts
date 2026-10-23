'use client';

/**
 * Whether this page was asked for its demonstration (`?demo=1`, the house's
 * demo flag, `demo-mandate.ts`), read in the browser, so a page that renders
 * once for every reader can still print a demo for the one who asks. The
 * server and the first paint print the record, never the demo.
 */

import { useSyncExternalStore } from 'react';
import { DEMO_QUERY_FLAG, isDemoRequested } from '@sync/civic/living-consensus/demo-mandate';

const onNavigation = (change: () => void): (() => void) => {
  window.addEventListener('popstate', change);
  return () => window.removeEventListener('popstate', change);
};
const askedHere = (): boolean =>
  isDemoRequested(new URLSearchParams(window.location.search).get(DEMO_QUERY_FLAG) ?? undefined);
const neverOnServer = (): boolean => false;

export const useDemoRequested = (): boolean =>
  useSyncExternalStore(onNavigation, askedHere, neverOnServer);
