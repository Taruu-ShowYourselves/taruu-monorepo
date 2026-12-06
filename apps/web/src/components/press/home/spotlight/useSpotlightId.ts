'use client';

import { useSyncExternalStore } from 'react';
import { spotlightHash, voteOfHash } from '@sync/civic/living-consensus/spotlight';

/** Everyone reading the spotlight's vote, told when a move writes it. */
const readers = new Set<() => void>();

const subscribe = (onChange: () => void): (() => void) => {
  readers.add(onChange);
  window.addEventListener('hashchange', onChange);
  return () => {
    readers.delete(onChange);
    window.removeEventListener('hashchange', onChange);
  };
};

const fromLink = (): string | null => voteOfHash(window.location.hash);
/** The server and the first paint print the first vote. */
const fromServer = (): null => null;

/**
 * Moves the spotlight to `id`: the link's hash names it (`#v=<id>`) and
 * every reader is told. `history.replaceState` with no state of its own, so
 * the router keeps the new address as the page's (a later refresh keeps the
 * reader's vote) and the reader's history gains no entry per step.
 */
export const writeSpotlight = (id: string): void => {
  window.history.replaceState(null, '', spotlightHash(id));
  readers.forEach((reader) => reader());
};

/**
 * The spotlight's one source of truth (docs/HOME_SPOTLIGHT.md §3.4): the
 * vote the link names, null for none (the first vote). Read through
 * `useSyncExternalStore`, so the server and the first paint agree on the
 * first vote and a restored link takes over as the client does.
 */
export const useSpotlightId = (): string | null =>
  useSyncExternalStore(subscribe, fromLink, fromServer);
