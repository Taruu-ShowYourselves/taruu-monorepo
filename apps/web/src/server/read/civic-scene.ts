import 'server-only';
import { cache } from 'react';
import { errAsync, okAsync, ResultAsync } from 'neverthrow';
import {
  getActiveVoteWithRelations,
  getCardArtByVoteIds,
  getCivicSceneRowsPage,
  type CivicSceneRow,
} from '@/lib/supabase/db';
import { dbError, notFound, type AppError } from '@/server/http/errors';
import { toDeskTopic } from '@/components/press/sections/deskData';
import type { DeskEntry } from '@/components/press/sections/TopicDialog';
import type { SceneVote } from '@/lib/living-consensus/domain';
import { toSceneVote } from './civic-scene-adapter';

/** PostgREST's row cap; a shorter page is the last one. */
const PAGE_SIZE = 1000;

async function readAllRows(municipality?: string): Promise<CivicSceneRow[]> {
  const rows: CivicSceneRow[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const page = await getCivicSceneRowsPage(from, from + PAGE_SIZE - 1, municipality);
    rows.push(...page);
    if (page.length < PAGE_SIZE) return rows;
  }
}

/**
 * Every open, public, municipal topic - complete, for the civic scene -
 * optionally for one municipality.
 *
 * Unlike the desk's `activeVotesWithOptions`, a failure is a failure: the
 * canvas renders "unavailable" rather than an empty field that would claim
 * nothing is open. Memoised per request.
 */
export const civicSceneVotes = cache(
  (municipality?: string): ResultAsync<SceneVote[], AppError> =>
    ResultAsync.fromPromise(readAllRows(municipality), (cause) =>
      dbError('civicScene.read', cause)
    ).map((rows) => rows.map(toSceneVote))
);

/**
 * One topic of the scene as the desk's own entry, so the field opens the same
 * TopicDialog - and the same participation flow - the desks do. Built with the
 * desks' mapper; the plate rides along when the art job has made one.
 */
export function civicSceneEntry(voteId: string): ResultAsync<DeskEntry, AppError> {
  return ResultAsync.fromPromise(
    Promise.all([getActiveVoteWithRelations(voteId), getCardArtByVoteIds([voteId])]),
    (cause) => dbError('civicScene.entry', cause)
  ).andThen(([vote, art]) =>
    vote
      ? okAsync<DeskEntry, AppError>({
          municipality: vote.municipality_id,
          topic: toDeskTopic(vote, art.get(vote.id) ?? null),
        })
      : errAsync<DeskEntry, AppError>(notFound('vote'))
  );
}
