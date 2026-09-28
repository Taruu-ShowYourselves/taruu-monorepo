import 'server-only';
import { cache } from 'react';
import { ResultAsync } from 'neverthrow';
import { KNESSET_SCOPE, reactionsTotalOf } from '@sync/shared';
import { knessetHeat } from '@/lib/knesset/printRun';
import {
  getCivicBallotRowsPage,
  getKnessetRankingsByVoteIds,
  type CivicBallotRow,
  type CivicBallotSource,
} from '@/lib/supabase/db';
import { dbError, type AppError } from '@/server/http/errors';
import { byAuthoring, type CivicBallot, type SourceActivity } from '@/lib/living-consensus/ballot';
import { toSceneVote } from './civic-scene-adapter';

/** PostgREST's row cap; a shorter page is the last one. */
const PAGE_SIZE = 1000;

async function readAllRows(scope: string, nowIso: string): Promise<CivicBallotRow[]> {
  const rows: CivicBallotRow[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const page = await getCivicBallotRowsPage(from, from + PAGE_SIZE - 1, scope, nowIso);
    rows.push(...page);
    if (page.length < PAGE_SIZE) return rows;
  }
}

const sourceOf = (row: CivicBallotRow): CivicBallotSource | null =>
  (Array.isArray(row.vote_sources) ? row.vote_sources[0] : row.vote_sources) ?? null;

const activityOf = (source: CivicBallotSource | null): SourceActivity | null =>
  source
    ? {
        comments: Math.max(0, source.comments_count ?? 0),
        reactions: reactionsTotalOf(source.reactions ?? null),
        posts: Math.max(0, source.post_count ?? 0),
        url: source.source_url,
        observedAt: source.fetched_at,
      }
    : null;

/** Ledger row → CivicBallot: the only place this shape becomes the section's input. */
export function toCivicBallot(row: CivicBallotRow): CivicBallot {
  const summary = row.description?.trim() ?? '';
  return {
    vote: toSceneVote(row),
    openedAt: row.opened_at,
    summary: summary === '' ? null : summary,
    options: (row.vote_options ?? [])
      .map((option) => ({ id: option.id, label: option.text, createdAt: option.created_at }))
      .sort(byAuthoring)
      .map(({ id, label }) => ({ id, label })),
    source: activityOf(sourceOf(row)),
  };
}

/**
 * The Knesset's ballots carry the national desk's heat - the ranker's where it
 * ranked them (`knessetHeat`) - so every reader of the desk sets one order. The
 * rankings read degrades to none, leaving the source's heat.
 */
async function withKnessetHeat(ballots: CivicBallot[]): Promise<CivicBallot[]> {
  const rankings = await getKnessetRankingsByVoteIds(ballots.map(({ vote }) => vote.id));
  return ballots.map((ballot) => ({
    ...ballot,
    vote: { ...ballot.vote, heat: knessetHeat(rankings.get(ballot.vote.id), ballot.vote.heat) },
  }));
}

/**
 * Every open ballot of one scope - a municipality, or the Knesset - complete. A
 * failure is a failure: the section renders "unavailable", never an empty desk.
 * Memoised per request.
 */
export const civicBallots = cache(
  (scope: string, now: number): ResultAsync<CivicBallot[], AppError> =>
    ResultAsync.fromPromise(
      readAllRows(scope, new Date(now).toISOString()).then((rows) => {
        const ballots = rows.map(toCivicBallot);
        return scope === KNESSET_SCOPE ? withKnessetHeat(ballots) : ballots;
      }),
      (cause) => dbError('civicBallots.read', cause)
    )
);
