import 'server-only';
import { cache } from 'react';
import { ResultAsync } from 'neverthrow';
import { getClosedBallotRowsPage, type ClosedBallotRow } from '@/lib/supabase/db';
import { dbError, type AppError } from '@/server/http/errors';
import { byAuthoring } from '@/lib/living-consensus/ballot';
import type { ClosedBallot } from '@/lib/living-consensus/closed';
import { CIVIC_VOTES } from '@/lib/living-consensus/params';

/** PostgREST's row cap; a shorter page is the last one. */
const PAGE_SIZE = 1000;
const DAY_MS = 86_400_000;

async function readAllRows(scope: string, sinceIso: string, nowIso: string) {
  const rows: ClosedBallotRow[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const page = await getClosedBallotRowsPage(from, from + PAGE_SIZE - 1, scope, sinceIso, nowIso);
    rows.push(...page);
    if (page.length < PAGE_SIZE) return rows;
  }
}

/** Ledger row → ClosedBallot; results in authoring order, never by count. */
export function toClosedBallot(row: ClosedBallotRow): ClosedBallot {
  return {
    id: row.id,
    title: row.title,
    scope: row.municipality_id,
    category: row.category,
    openedAt: row.opened_at,
    closedAt: row.end_date,
    participants: Math.max(0, row.participant_count ?? 0),
    results: (row.vote_options ?? [])
      .map((option) => ({
        id: option.id,
        label: option.text,
        votes: Math.max(0, option.votes ?? 0),
        createdAt: option.created_at,
      }))
      .sort(byAuthoring)
      .map(({ id, label, votes }) => ({ id, label, votes })),
  };
}

/**
 * One scope's ballots closed within the record window. A failure is a
 * failure: the record says it could not be read, never "nothing closed".
 */
export const closedBallots = cache(
  (scope: string, now: number): ResultAsync<ClosedBallot[], AppError> =>
    ResultAsync.fromPromise(
      readAllRows(
        scope,
        new Date(now - CIVIC_VOTES.record.windowDays * DAY_MS).toISOString(),
        new Date(now).toISOString()
      ),
      (cause) => dbError('closedBallots.read', cause)
    ).map((rows) => rows.map(toClosedBallot))
);
