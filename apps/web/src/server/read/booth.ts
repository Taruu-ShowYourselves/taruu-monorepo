import 'server-only';
import { cache } from 'react';
import type { ResultAsync } from 'neverthrow';
import { BENTO_LIMITS, boothChoiceOf, boothVoteOf, type BoothVote } from '@/lib/home-bento';
import type { AppError } from '@/server/http/errors';
import { openDetailsNow, openIndex, sceneVoteOf } from './open-record';

/**
 * The open votes the house ranking puts first, as many as `limit`, memoised
 * for one request per limit. The ranking chooses them against every open
 * vote in the open index; their details are read now, outside the shared
 * reading, so a vote whose option set changed prints the new set when its
 * page is read again (docs/SITE_BENTO_LIVE.md §3). A vote closed or hidden
 * since the index chose it prints as one fewer. A failed read stays a
 * failure: the surface prints that it could not be read.
 */
const rankedOpenVotes = cache(
  (limit: number): ResultAsync<BoothVote[], AppError> =>
    openIndex()
      .map((index) => boothChoiceOf(index.map(sceneVoteOf), Date.now(), limit))
      .andThen(openDetailsNow)
      .map((details) => details.map(boothVoteOf))
);

/** The bento study's vote boxes (docs/LIVE_TALLY.md §5). */
export const boothVotes = (): ResultAsync<BoothVote[], AppError> =>
  rankedOpenVotes(BENTO_LIMITS.booth);

/**
 * The spotlight's votes (docs/HOME_SPOTLIGHT.md §3.3): the booth's own read
 * on the same path, as many as the spotlight holds.
 */
export const spotlightVotes = (): ResultAsync<BoothVote[], AppError> =>
  rankedOpenVotes(BENTO_LIMITS.spotlight);
