import 'server-only';
import { cache } from 'react';
import { ResultAsync } from 'neverthrow';
import { KNESSET_SCOPE } from '@sync/shared';
import type { RecordScope } from '@sync/shared/contracts';
import {
  getLatestClosedVotes,
  getMostDiscussedClosedVotes,
  getVotesPage,
  getVoteTownsPage,
} from '@/lib/supabase/db';
import { readAllPages } from '@/lib/supabase/pages';
import type { Vote, VoteOption } from '@/lib/supabase/types';
import { CLOSED_STATUSES, recordStateOf, type RecordState } from '@/lib/living-consensus/closed';
import { recordFactsOf } from '@/server/domain/votes/vote';
import { RECORD_READ } from '@/lib/living-consensus/params';
import { dbError, type AppError } from '@/server/http/errors';
import { sharedRead, type SharedReading } from './shared';

/** One vote as the record prints it. */
export interface RecordEntry {
  readonly id: string;
  readonly title: string;
  readonly town: string;
  /** When it closed (ISO), or null when the row carries no end. */
  readonly closedAt: string | null;
  readonly participants: number;
  readonly state: RecordState;
  /** The comments its source discussion drew, when it came from one and the read carries it. */
  readonly discussion?: number;
}

/*
 * The closed record's raw reads, each shared by every reader for the record's
 * window (`sharedRead`). A vote's state depends on the time of the render, so
 * the entries below are derived from the shared rows at each read, never kept.
 */
const CLOSED_READING: SharedReading = { windowSeconds: RECORD_READ.closedSeconds, carries: 'vote' };
const latestClosedRows = sharedRead('latest-closed', CLOSED_READING, getLatestClosedVotes);
const discussedClosedRows = sharedRead(
  'discussed-closed',
  CLOSED_READING,
  getMostDiscussedClosedVotes
);
const closedRows = sharedRead('closed-page', CLOSED_READING, getVotesPage);
const closedTownRows = sharedRead('closed-towns', CLOSED_READING, () =>
  readAllPages((from, to) => getVoteTownsPage(from, to, { statuses: CLOSED_STATUSES }))
);

/** Rows as record entries at `now`; a row that is not on the public record is left out. */
const entriesOf = (rows: readonly (Vote & { options: VoteOption[] })[], now: number): RecordEntry[] =>
  rows.flatMap((row) => {
    const state = recordStateOf(recordFactsOf(row), now);
    return state === null
      ? []
      : [
          {
            id: row.id,
            title: row.title,
            town: row.municipality_id,
            closedAt: row.end_date ?? null,
            participants: row.participant_count ?? 0,
            state,
          },
        ];
  });

/**
 * The latest closures of a scope, each labelled by its state on the record
 * (`recordStateOf`, docs/SITE_BENTO_LIVE.md §2) at the time of the read. A
 * failed read is a failure, never an empty record.
 */
export const latestClosures = cache(
  (scope: RecordScope, limit: number): ResultAsync<readonly RecordEntry[], AppError> =>
    ResultAsync.fromPromise(latestClosedRows({ scope, limit }), (cause) =>
      dbError('latestClosures.read', cause)
    ).map((rows) => entriesOf(rows, Date.now()))
);

/**
 * A scope's most discussed closures, each with the comments its source
 * discussion drew, each topic once: the pipeline filed some topics twice
 * (the same town, title and discussion), so the first of each is kept.
 */
export const mostDiscussedClosures = cache(
  (scope: RecordScope, limit: number, read: number): ResultAsync<readonly RecordEntry[], AppError> =>
    ResultAsync.fromPromise(discussedClosedRows({ scope, limit: read }), (cause) =>
      dbError('mostDiscussedClosures.read', cause)
    ).map((rows) => {
      const seen = new Set<string>();
      const once = rows.filter((row) => {
        const key = JSON.stringify([row.municipality_id, row.title.trim()]);
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
      const comments = new Map(once.map((row) => [row.id, row.comments]));
      return entriesOf(once, Date.now())
        .slice(0, limit)
        .map((entry) => ({ ...entry, discussion: comments.get(entry.id) ?? 0 }));
    })
);

export interface RecordPage {
  readonly entries: readonly RecordEntry[];
  /** Every closed vote the filter matches. */
  readonly total: number;
}

/** One page of the closed record, newest closure first, optionally one town's. */
export const closedRecordPage = cache(
  (town: string | null, offset: number, limit: number): ResultAsync<RecordPage, AppError> =>
    ResultAsync.fromPromise(
      closedRows({
        municipality: town ?? undefined,
        status: CLOSED_STATUSES,
        order: 'closed',
        offset,
        limit,
      }),
      (cause) => dbError('closedRecordPage.read', cause)
    ).map(({ rows, total }) => ({ entries: entriesOf(rows, Date.now()), total }))
);

/** Each town with a closed vote, and how many it has; the Knesset is not a town. */
export const closedTowns = cache(
  (): ResultAsync<ReadonlyMap<string, number>, AppError> =>
    ResultAsync.fromPromise(closedTownRows(), (cause) => dbError('closedTowns.read', cause)).map(
      (towns) =>
        towns
          .filter((town) => town !== KNESSET_SCOPE)
          .reduce(
            (counts, town) => counts.set(town, (counts.get(town) ?? 0) + 1),
            new Map<string, number>()
          )
    )
);
