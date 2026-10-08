/**
 * Use-case: list votes, optionally filtered by municipality/status.
 */

import { okAsync, type ResultAsync } from 'neverthrow';
import type { RecordScope, VotePhase } from '@sync/shared/contracts';
import {
  listVotes as repoListVotes,
  listActiveVotesWithOptions,
} from '@/server/infra/supabase/vote.repo';
import { recordStateOf } from '@/lib/living-consensus/closed';
import {
  inScope,
  listingOrderOf,
  recordFactsOf,
  statusesOf,
  toVoteDto,
  toVoteOptionDto,
  toVoteSourceDto,
  type VoteDto,
  type VoteOptionDto,
  type VoteSourceDto,
  type PublicVoteStatus,
} from '@/server/domain/votes/vote';
import type { AppError } from '@/server/http/errors';

export interface ListVotesQuery {
  municipality?: string;
  status?: PublicVoteStatus;
  /** A phase of the vote's life (`PHASE_STATUSES`); narrowed by `status` when both are given. */
  phase?: VotePhase;
  /** The municipal or the national record; omitted, both. */
  scope?: RecordScope;
  /** Include option tallies - supported for active votes only. */
  includeOptions?: boolean;
  /** Page size and start (GetVotesQuerySchema); the listing is never unbounded. */
  limit?: number;
  offset?: number;
}

/** The page a listing returns when the caller names none: the contract's ceiling. */
export const VOTES_PAGE_SIZE = 100;

export function listVotes(
  query: ListVotesQuery
): ResultAsync<
  {
    votes: (VoteDto & {
      options?: VoteOptionDto[];
      source?: VoteSourceDto | null;
    })[];
    /** Every vote the filter matches, across pages. */
    total?: number;
  },
  AppError
> {
  const statuses = statusesOf(query.phase, query.status);
  // A phase and a status that share nothing read nothing, never more.
  if (statuses !== undefined && statuses.length === 0) return okAsync({ votes: [], total: 0 });
  const activeOnly = statuses === undefined || (statuses.length === 1 && statuses[0] === 'active');
  if (query.includeOptions && activeOnly) {
    return listActiveVotesWithOptions(query.municipality).map((rows) => ({
      votes: rows.filter((row) => inScope(row.municipality_id, query.scope)).map((row) => ({
        ...toVoteDto(row),
        recordState: recordStateOf(recordFactsOf(row), Date.now()),
        options: row.options.map((option) => toVoteOptionDto(option)),
        // Source engagement rides along with the tallies: every surface that
        // ranks by heat (live map, desks) needs both in one round-trip.
        source: row.source ? toVoteSourceDto(row.source) : null,
      })),
    }));
  }
  return repoListVotes({
    municipality: query.municipality,
    status: statuses,
    scope: query.scope,
    order: listingOrderOf(statuses),
    offset: query.offset ?? 0,
    limit: query.limit ?? VOTES_PAGE_SIZE,
  }).map(({ rows, total }) => {
    // Every listed vote says where it stands on the record, so no reader has
    // to infer an outcome from its status (docs/SITE_BENTO_LIVE.md §2).
    const now = Date.now();
    return {
      votes: rows.map((row) => ({
        ...toVoteDto(row),
        options: row.options.map((option) => toVoteOptionDto(option)),
        recordState: recordStateOf(recordFactsOf(row), now),
      })),
      total,
    };
  });
}
