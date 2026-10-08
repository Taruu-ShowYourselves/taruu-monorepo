import 'server-only';
import { cache } from 'react';
import { ResultAsync } from 'neverthrow';
import { getLatestClosedVotes } from '@/lib/supabase/db';
import { recordStateOf, type RecordState } from '@/lib/living-consensus/closed';
import { dbError, type AppError } from '@/server/http/errors';

/** One closed vote as the record prints it. */
export interface RecordEntry {
  readonly id: string;
  readonly title: string;
  readonly town: string;
  /** When it closed (ISO), or null when the row carries no end. */
  readonly closedAt: string | null;
  readonly participants: number;
  readonly state: RecordState;
}

export type RecordScope = 'municipal' | 'national';

/**
 * The latest closures of a scope, each labelled by its state on the record
 * (`recordStateOf`, docs/SITE_BENTO_LIVE.md §2) at the time of the read. A
 * failed read is a failure, never an empty record.
 */
export const latestClosures = cache(
  (scope: RecordScope, limit: number): ResultAsync<readonly RecordEntry[], AppError> =>
    ResultAsync.fromPromise(getLatestClosedVotes({ scope, limit }), (cause) =>
      dbError('latestClosures.read', cause)
    ).map((rows) => {
      const now = Date.now();
      return rows.flatMap((row): RecordEntry[] => {
        const state = recordStateOf(
          {
            status: row.status,
            endsAt: row.end_date ?? null,
            participants: row.participant_count ?? 0,
            tallies: row.options.map((option) => option.votes ?? 0),
            resolution: row.resolution_status ?? null,
          },
          now
        );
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
    })
);
