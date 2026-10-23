import 'server-only';
import { errAsync, okAsync, ResultAsync } from 'neverthrow';
import {
  isBreakdownReading,
  suppressedOf,
  type BreakdownReading,
} from '@sync/civic/living-consensus/breakdown';
import type { TallyOption } from '@sync/civic/living-consensus/tally';
import { getBreakdownVote, getVoteBreakdownReading, type BreakdownOption } from '@/lib/supabase/db';
import { dbError, internal, notFound, type AppError } from '@/server/http/errors';

const tallyOptionOf = (option: BreakdownOption): TallyOption => ({
  id: option.id,
  label: option.text,
  votes: option.votes ?? 0,
  createdAt: option.created_at,
});

/**
 * A vote's breakdowns as they may leave the server (docs/LIVE_TALLY.md §4.4):
 * its released counters, with only the cells of the rows that print
 * (`suppressedOf`), for the page to print with `breakdownOf`.
 *
 * Read on every request and never kept: a kept reading would outlive a
 * takedown, since the tag cache records no invalidation in production
 * (docs/CACHE_PRODUCTION.md). The vote is read after its counters, so a hide
 * that commits before the vote is read takes the breakdown with it. A vote
 * the public cannot see is not found; a reading that is not one, a count
 * below its floor among them, is a failure and prints nothing.
 */
export function voteBreakdown(voteId: string): ResultAsync<BreakdownReading, AppError> {
  return ResultAsync.fromPromise(getVoteBreakdownReading(voteId), (cause) =>
    dbError('voteBreakdown.reading', cause)
  ).andThen((reading) =>
    ResultAsync.fromPromise(getBreakdownVote(voteId), (cause) =>
      dbError('voteBreakdown.vote', cause)
    ).andThen((vote) => {
      if (vote === null || reading === null) return errAsync(notFound('vote'));
      if (!isBreakdownReading(reading)) {
        return errAsync(internal('vote_breakdown_reading returned a body that is not a reading'));
      }
      return okAsync(suppressedOf(reading, vote.options.map(tallyOptionOf)));
    })
  );
}
