import 'server-only';
import { cache } from 'react';
import { ResultAsync } from 'neverthrow';
import { getActiveVotesWithOptions } from '@/lib/supabase/db';
import { dbError, type AppError } from '@/server/http/errors';

/** One open vote with its options and source, as the ledger reads it. */
export type ActiveVoteRow = Awaited<ReturnType<typeof getActiveVotesWithOptions>>[number];

/**
 * Every active vote network-wide, memoised for the lifetime of one request.
 *
 * The front page prints its desks off one ledger: the civic desk takes the
 * municipal rows, the national desk the Knesset ones, and the hero counts
 * them. React's `cache` collapses that to one round-trip, and each reader
 * filters the shared payload for its own scope. Argument-free on purpose:
 * `cache` keys on arguments, so a scoped variant would open a second entry.
 *
 * A failed read is a failure (docs/SITE_BENTO_LIVE.md §2): the reader
 * prints that it could not be read, never an empty ledger. A build-time
 * prerender with no service-role key (#39) prints that state too, and ISR
 * refills the page at runtime.
 */
export const activeVotes = cache(
  (): ResultAsync<ActiveVoteRow[], AppError> =>
    ResultAsync.fromPromise(getActiveVotesWithOptions(), (cause) =>
      dbError('activeVotes.read', cause)
    )
);

/**
 * The legacy desks' contract on top of `activeVotes`: a failed read prints
 * their empty desk. Only ConsensusDesk, KnessetDesk, FrontPageLead and the
 * card-art read use it; it goes when the record desks replace them
 * (docs/SITE_BENTO_LIVE.md §8, item 6).
 */
export const activeVotesWithOptions = cache(
  async (): Promise<ActiveVoteRow[]> => (await activeVotes()).unwrapOr([])
);
