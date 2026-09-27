'use client';

import { useCallback, useEffect, useRef } from 'react';
import { nextRefetchAt } from '@/lib/living-consensus/live';
import { LIVE } from '@/lib/living-consensus/params';
import type { SceneVote } from '@/lib/living-consensus/domain';

interface SceneRefreshOptions {
  readonly scopeId: string | null;
  /** Only while the field is watched; a hidden field does not poll. */
  readonly enabled: boolean;
  /** A fresh read for the scope it was made for. */
  readonly onVotes: (scopeId: string, votes: SceneVote[]) => void;
}

/**
 * Keeps the open scope's scene current: membership, participation, closes and
 * moderation arrive with no event of their own. One request in flight; a
 * requested refresh waits out a short quiet period and never lands inside the
 * edge-cache window of the last read; a slow safety cadence runs while the
 * field is watched, and returning to the tab reads again. A failed read keeps
 * the last known scene. A response for a scope the reader has left is dropped.
 */
export function useSceneRefresh({ scopeId, enabled, onVotes }: SceneRefreshOptions) {
  const scopeRef = useRef(scopeId);
  const onVotesRef = useRef(onVotes);
  const lastFetchAt = useRef(Date.now());
  const inFlight = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** Read outcomes, for the debug overlay's refresh lag. */
  const counters = useRef({
    reads: 0,
    failures: 0,
    lastReadAt: 0,
    lastSuccessAt: 0,
  });

  useEffect(() => {
    scopeRef.current = scopeId;
    onVotesRef.current = onVotes;
  }, [scopeId, onVotes]);

  const run = useCallback(async () => {
    timer.current = null;
    const scope = scopeRef.current;
    if (!scope || inFlight.current) return;
    inFlight.current = true;
    lastFetchAt.current = Date.now();
    try {
      counters.current.reads += 1;
      counters.current.lastReadAt = Date.now();
      const response = await fetch(`/api/civic-scene?municipality=${encodeURIComponent(scope)}`);
      if (!response.ok) throw new Error(`civic scene ${response.status}`);
      const body = (await response.json()) as { votes: SceneVote[] };
      counters.current.lastSuccessAt = Date.now();
      if (scopeRef.current === scope) onVotesRef.current(scope, body.votes);
    } catch {
      /* Last known scene stands; the next cadence tries again. */
      counters.current.failures += 1;
    } finally {
      inFlight.current = false;
    }
  }, []);

  const request = useCallback(() => {
    if (timer.current) return;
    const now = Date.now();
    timer.current = setTimeout(
      () => void run(),
      Math.max(0, nextRefetchAt(now, lastFetchAt.current) - now)
    );
  }, [run]);

  useEffect(() => {
    if (!enabled) return;
    const safety = setInterval(() => {
      if (Date.now() - lastFetchAt.current >= LIVE.safetyRefetchMs) void run();
    }, LIVE.safetyRefetchMs);
    const onVisible = () => {
      if (document.visibilityState === 'visible') request();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(safety);
      document.removeEventListener('visibilitychange', onVisible);
      if (timer.current) clearTimeout(timer.current);
      timer.current = null;
    };
  }, [enabled, run, request]);

  // A scope just switched to was read by the switch itself.
  useEffect(() => {
    lastFetchAt.current = Date.now();
  }, [scopeId]);

  const metrics = useCallback(() => ({ ...counters.current }), []);

  return { request, metrics };
}
