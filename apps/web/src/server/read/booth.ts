import 'server-only';
import { cache } from 'react';
import type { ResultAsync } from 'neverthrow';
import { boothOf, type BoothRow, type BoothVote } from '@/lib/home-bento';
import type { AppError } from '@/server/http/errors';
import { activeVotes, type ActiveVoteRow } from './active-votes';
import { toSceneVote } from './civic-scene-adapter';

/** An open vote as the booth reads it: the scene the ranking reads, and the ballot. */
const boothRowOf = (row: ActiveVoteRow): BoothRow => ({
  scene: toSceneVote({ ...row, vote_sources: row.source }),
  // Absent until the reopening's migration is applied: a vote never reopened.
  reopenedAt: row.reopened_at ?? null,
  options: row.options.map((option) => ({
    id: option.id,
    label: option.text,
    votes: option.votes ?? 0,
    createdAt: option.created_at,
  })),
});

/**
 * The opening's vote boxes (docs/LIVE_TALLY.md §5), memoised for one
 * request, off the open ledger every reader shares (`activeVotes`). A failed
 * read stays a failure: the booth prints that it could not be read.
 */
export const boothVotes = cache(
  (): ResultAsync<BoothVote[], AppError> =>
    activeVotes().map((rows) => boothOf(rows.map(boothRowOf), Date.now()))
);
