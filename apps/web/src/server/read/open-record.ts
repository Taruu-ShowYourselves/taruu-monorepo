import 'server-only';
import { cache } from 'react';
import { okAsync, ResultAsync } from 'neverthrow';
import { hotnessOf, reactionsTotalOf, type CivicCategory } from '@sync/shared';
import {
  getOpenDetailsByIds,
  getOpenIndexPage,
  type OpenDetailDbRow,
  type OpenIndexDbRow,
} from '@/lib/supabase/db';
import { logger } from '@/lib/logger';
import { readAllPages } from '@/lib/supabase/pages';
import type { Vote, VoteOption, VoteSource } from '@/lib/supabase/types';
import { RECORD_READ } from '@/lib/living-consensus/params';
import type { SceneVote } from '@/lib/living-consensus/domain';
import { dbError, type AppError } from '@/server/http/errors';
import { sharedRead } from './shared';

/**
 * The open record (docs/SITE_BENTO_LIVE.md §3): what a reading holds is set
 * by what the surfaces print, never by how many votes are open. The index
 * holds every open vote with only what a count, a per-town aggregate or a
 * ranking reads; the details hold what a surface prints, for the votes it
 * prints. Both are shared readings that carry votes, refreshed on the
 * ledger's poll, and eventually consistent with each other.
 */

/** One open vote as the index keeps it. */
export interface OpenIndexRow {
  readonly id: string;
  readonly title: string;
  /** The municipality the topic is addressed to, or the Knesset scope. */
  readonly town: string;
  readonly category: CivicCategory | null;
  /** When the topic was raised (`created_at`). */
  readonly raisedAt: string;
  /** When its ballot closes (`end_date`). */
  readonly endsAt: string;
  /** Residents who took part (`participant_count`). */
  readonly participants: number;
  /** The sum of its options' tallies, kept apart from the participants. */
  readonly ballots: number;
  /** Its source's engagement, comments and reactions apart; null when it has no source. */
  readonly source: { readonly comments: number; readonly reactions: number } | null;
  /** A Knesset item's editorial hotness, 0-100; null when unranked or municipal. */
  readonly editorialHotness: number | null;
}

/** What a surface prints of a vote beyond the index, in the record's own field names. */
export type OpenDetail = Pick<
  Vote,
  | 'id'
  | 'title'
  | 'description'
  | 'municipality_id'
  | 'category'
  | 'participant_count'
  | 'end_date'
  | 'created_at'
  | 'reopened_at'
> & {
  readonly options: Pick<VoteOption, 'id' | 'text' | 'votes' | 'created_at'>[];
  readonly source: Pick<
    VoteSource,
    'post_count' | 'comments_count' | 'reactions' | 'source_url' | 'fetched_at'
  > | null;
};

const oneOf = <T>(embedded: T | T[] | null): T | null =>
  Array.isArray(embedded) ? (embedded[0] ?? null) : embedded;

/** A count as the record keeps it; a value the database should never hold reads as none. */
const countOf = (value: number | null | undefined): number =>
  typeof value === 'number' && Number.isFinite(value) ? Math.max(0, value) : 0;

export function indexRowOf(row: OpenIndexDbRow): OpenIndexRow {
  const source = oneOf(row.vote_sources);
  return {
    id: row.id,
    title: row.title,
    town: row.municipality_id,
    category: row.category,
    raisedAt: row.created_at,
    endsAt: row.end_date,
    participants: countOf(row.participant_count),
    ballots: (row.vote_options ?? []).reduce((sum, option) => sum + countOf(option.votes), 0),
    source:
      source === null
        ? null
        : {
            comments: countOf(source.comments_count),
            reactions: reactionsTotalOf(source.reactions),
          },
    editorialHotness: oneOf(row.knesset_rankings)?.hotness ?? null,
  };
}

/** The index row as the house ranking reads it (`rankByPressure`, `compareVotes`). */
export function sceneVoteOf(row: OpenIndexRow): SceneVote {
  return {
    id: row.id,
    title: row.title,
    municipality: row.town,
    category: row.category,
    heat: row.source === null ? 0 : hotnessOf(row.source.comments, row.source.reactions),
    participants: row.participants,
    endDate: row.endsAt,
  };
}

export function detailOf(row: OpenDetailDbRow): OpenDetail {
  const { vote_options, vote_sources, ...vote } = row;
  return { ...vote, options: vote_options ?? [], source: oneOf(vote_sources) };
}

/** Each row once, the first read of it kept: a page boundary that shifts mid-read repeats a row. */
const firstOfEach = (rows: readonly OpenIndexRow[]): OpenIndexRow[] => {
  const seen = new Set<string>();
  return rows.filter((row) => {
    if (seen.has(row.id)) return false;
    seen.add(row.id);
    return true;
  });
};

/** Code-unit order, each id once: the same votes in any order are one reading. */
export function canonicalIds(ids: readonly string[]): string[] {
  return [...new Set(ids)].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}

/** The rows in the order the ids name them, each once; an id with no row is left out. */
export function inOrderOf<Row extends { readonly id: string }>(
  ids: readonly string[],
  rows: readonly Row[]
): Row[] {
  const byId = new Map(rows.map((row) => [row.id, row]));
  return [...new Set(ids)].flatMap((id) => {
    const row = byId.get(id);
    return row === undefined ? [] : [row];
  });
}

/**
 * Every open vote, page by page, ordered by id. What the read took is said
 * with it (the votes, the pages, the time), so the index's growth is seen
 * before it nears the data cache's limit; its size is `sharedRead`'s to
 * measure.
 */
async function readOpenIndex(): Promise<OpenIndexRow[]> {
  const started = performance.now();
  let pages = 0;
  const rows = await readAllPages((from, to) => {
    pages += 1;
    return getOpenIndexPage(from, to);
  });
  const index = firstOfEach(rows.map(indexRowOf));
  logger.info('The open index was read', {
    votes: index.length,
    pages,
    ms: Math.round(performance.now() - started),
  });
  return index;
}

const indexReading = sharedRead(
  'open-index',
  { windowSeconds: RECORD_READ.openSeconds, carries: 'vote' },
  readOpenIndex
);

const detailsReading = sharedRead(
  'open-details',
  { windowSeconds: RECORD_READ.openSeconds, carries: 'vote' },
  async (ids: readonly string[]) => (await getOpenDetailsByIds(ids)).map(detailOf)
);

/**
 * Every open vote, as the index keeps it, memoised for one request. A failed
 * read is a failure (docs/SITE_BENTO_LIVE.md §2): the reader prints that it
 * could not be read, never an empty record.
 */
export const openIndex = cache(
  (): ResultAsync<readonly OpenIndexRow[], AppError> =>
    ResultAsync.fromPromise(indexReading(), (cause) => dbError('openIndex.read', cause))
);

type DetailsRead = (key: string) => ResultAsync<readonly OpenDetail[], AppError>;

/** One details reading per set of votes, memoised for one request by its canonical key. */
const sharedDetailsOf: DetailsRead = cache((key: string) =>
  ResultAsync.fromPromise(detailsReading(key.split(',')), (cause) =>
    dbError('openDetails.read', cause)
  )
);

/** The same read made now, outside the shared reading, once per request per set of votes. */
const currentDetailsOf: DetailsRead = cache((key: string) =>
  ResultAsync.fromPromise(
    getOpenDetailsByIds(key.split(',')).then((rows) => rows.map(detailOf)),
    (cause) => dbError('openDetailsNow.read', cause)
  )
);

/**
 * The details of `ids` from `read`, asked by their canonical set and given
 * back in the order the ids name them. A vote the details no longer hold,
 * closed or hidden since the index chose it, is left out: it prints as one
 * vote fewer, never as one that could not be read.
 */
const detailsIn =
  (read: DetailsRead) =>
  (ids: readonly string[]): ResultAsync<OpenDetail[], AppError> => {
    const key = canonicalIds(ids);
    return key.length === 0
      ? okAsync([])
      : read(key.join(',')).map((details) => inOrderOf(ids, details));
  };

/** The details of the votes a surface prints, from the reading every reader shares. */
export const openDetails = detailsIn(sharedDetailsOf);

/**
 * The details of the votes a surface prints, read now (docs/SITE_BENTO_LIVE.md
 * §3): for a surface whose option sets must be current when it is printed
 * again. A box whose option set changed re-reads its page, and the shared
 * reading would hand it the old set until its next refresh.
 */
export const openDetailsNow = detailsIn(currentDetailsOf);
