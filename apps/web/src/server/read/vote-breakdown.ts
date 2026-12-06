import 'server-only';
import { cache } from 'react';
import { errAsync, okAsync, ResultAsync } from 'neverthrow';
import {
  isBreakdownReading,
  suppressedOf,
  type BreakdownReading,
} from '@sync/civic/living-consensus/breakdown';
import { questionsOpened } from '@sync/civic/living-consensus/consent';
import type { TallyOption } from '@sync/civic/living-consensus/tally';
import { getBreakdownVote, getVoteBreakdownReading, type BreakdownOption } from '@/lib/supabase/db';
import { dbError, internal, notFound, type AppError } from '@/server/http/errors';
import { readBreakdownFloor } from '@/server/infra/supabase/voter-profile.repo';

/**
 * The floor a surface's cuts print from (docs/HOME_SPOTLIGHT.md §3.3), read
 * once per request and only once the questions are open
 * (`questionsOpened()`). Null while they are closed, when no ballot can join
 * a cut, and when the floor cannot be read: the surface then neither reads
 * a breakdown nor promises one.
 */
export const openBreakdownFloor = cache(
  (): Promise<number | null> =>
    questionsOpened() ? readBreakdownFloor().unwrapOr(null) : Promise.resolve(null)
);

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
