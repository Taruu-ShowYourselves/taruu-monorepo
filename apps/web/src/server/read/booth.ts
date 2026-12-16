import 'server-only';
import { cache } from 'react';
import type { ResultAsync } from 'neverthrow';
import { BENTO_LIMITS, boothChoiceOf, boothVoteOf, type BoothVote } from '@/lib/home-bento';
import { leadingByScope, scopeOf } from '@/lib/vote-desk';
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

/**
 * The hero's votes (docs/HOME_VOTE_DESK.md §2 Hero): the open vote with the
 * most voters in each scope, the Knesset first, chosen against every open
 * vote in the open index and read now on the booth's path.
 */
export const leadingVotes = cache(
  (): ResultAsync<BoothVote[], AppError> =>
    openIndex()
      .map((index) =>
        leadingByScope(
          index,
          (row) => scopeOf(row.town),
          (row) => row.ballots
        ).map((row) => row.id)
      )
      .andThen(openDetailsNow)
      .map((details) => details.map(boothVoteOf))
);
