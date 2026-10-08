/**
 * Vote repository - Result-typed access to the votes/vote_options tables.
 *
 * Delegates to the db.ts query helpers (single query surface, mockable in
 * tests) and converts their throw/null conventions into explicit Results.
 */

import { ResultAsync } from 'neverthrow';
import {
  getActiveVotesWithOptions,
  getVotesPage,
  createVote as dbCreateVote,
  createVoteOptions as dbCreateVoteOptions,
} from '@/lib/supabase/db';
import { UniqueViolationError } from '@/lib/supabase/errors';
import type {
  Vote,
  VoteOption,
  VoteSource,
  InsertTables,
} from '@/lib/supabase/types';
import type { RecordScope } from '@sync/shared/contracts';
import type { PublicVoteStatus } from '@/server/domain/votes/vote';
import { conflict, dbError, type AppError } from '@/server/http/errors';

/** One page of public votes: a municipality or the whole country, a status or all public ones. */
export function listVotes(filter: {
  municipality?: string;
  /** The statuses to read; none means the public allow-list. */
  status?: readonly PublicVoteStatus[];
  scope?: RecordScope;
  /** Newest created first, or newest closure first (the record's). */
  order?: 'created' | 'closed';
  offset: number;
  limit: number;
}): ResultAsync<{ rows: (Vote & { options: VoteOption[] })[]; total: number }, AppError> {
  return ResultAsync.fromPromise(getVotesPage(filter), (cause) => dbError('votes.list', cause));
}

/** Active votes with option tallies + source engagement (list views). */
export function listActiveVotesWithOptions(
  municipality?: string
): ResultAsync<
  (Vote & { options: VoteOption[]; source: VoteSource | null })[],
  AppError
> {
  return ResultAsync.fromPromise(getActiveVotesWithOptions(municipality), (cause) =>
    dbError('votes.listWithOptions', cause)
  );
}

export function insertVote(row: InsertTables<'votes'>): ResultAsync<Vote, AppError> {
  return ResultAsync.fromPromise(dbCreateVote(row), (cause) =>
    // `ux_votes_live_topic` - the municipality already has an open ballot under
    // this title. A conflict, not an outage: the proposer should be told the
    // topic is already on the table, not shown a 500.
    cause instanceof UniqueViolationError
      ? conflict('a proposal with this title is already open in this municipality')
      : dbError('votes.insert', cause)
  );
}

export function insertVoteOptions(
  rows: InsertTables<'vote_options'>[]
): ResultAsync<VoteOption[], AppError> {
  return ResultAsync.fromPromise(dbCreateVoteOptions(rows), (cause) =>
    dbError('vote_options.insert', cause)
  );
}
