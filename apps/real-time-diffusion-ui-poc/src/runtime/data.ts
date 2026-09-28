/**
 * The civic reads (docs/REAL_TIME_DIFFUSION_UI.md §11): a scope's open
 * ballots and its record of closures from the readable site's API, on the
 * same origin. A read that fails is a state, never a throw: the desk prints
 * the copy's `unavailable`. One scope's reads are cancelled together when the
 * reader changes town.
 */

import type { CivicBallot } from '@sync/civic/living-consensus/ballot';
import type { ClosedRecord } from '@sync/civic/living-consensus/closed';
import type { DeskState } from '../pages/desks';

const BALLOTS = '/api/civic-ballots';
const RECORD = '/api/civic-record';

const scoped = (path: string, scope: string): string => {
  const url = new URL(path, 'http://same-origin');
  url.searchParams.set('municipality', scope);
  return `${url.pathname}${url.search}`;
};

async function readJson<T>(path: string, signal: AbortSignal): Promise<T | null> {
  try {
    const response = await fetch(path, { signal, headers: { accept: 'application/json' } });
    if (!response.ok) return null;
    return (await response.json()) as T;
  } catch {
    return null;
  }
}

/** A scope's desk: its open ballots, and its record when that read succeeds too. */
export async function readDesk(scope: string, signal: AbortSignal): Promise<DeskState> {
  const [ballots, record] = await Promise.all([
    readJson<{ ballots: readonly CivicBallot[] }>(scoped(BALLOTS, scope), signal),
    readJson<{ record: ClosedRecord }>(scoped(RECORD, scope), signal),
  ]);
  if (signal.aborted) return { kind: 'loading' };
  if (!ballots) return { kind: 'unavailable' };
  return { kind: 'ready', ballots: ballots.ballots, record: record?.record ?? null };
}
