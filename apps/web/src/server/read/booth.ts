import 'server-only';
import { cache } from 'react';
import type { ResultAsync } from 'neverthrow';
import { boothChoiceOf, boothVoteOf, type BoothVote } from '@/lib/home-bento';
import type { AppError } from '@/server/http/errors';
import { openDetailsNow, openIndex, sceneVoteOf } from './open-record';

/**
 * The opening's vote boxes (docs/LIVE_TALLY.md §5), memoised for one
 * request. The house ranking chooses them against every open vote in the
 * open index; their details are read now, outside the shared reading, so a
 * box whose option set changed prints the new set when its page is read
 * again (docs/SITE_BENTO_LIVE.md §3). A vote closed or hidden since the
 * index chose it prints as one box fewer. A failed read stays a failure:
 * the booth prints that it could not be read.
 */
export const boothVotes = cache(
  (): ResultAsync<BoothVote[], AppError> =>
    openIndex()
      .map((index) => boothChoiceOf(index.map(sceneVoteOf), Date.now()))
      .andThen(openDetailsNow)
      .map((details) => details.map(boothVoteOf))
);
