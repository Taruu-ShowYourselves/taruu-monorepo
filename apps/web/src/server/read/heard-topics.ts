import 'server-only';
import { cache } from 'react';
import { okAsync, ResultAsync } from 'neverthrow';
import {
  countHeardTopics,
  getDiscoveryTownNames,
  getHeardLedgerPage,
  getHeardTopicRowsPage,
  type HeardCursor,
  type HeardTopicFilter,
} from '@/lib/supabase/db';
import { tallyHeard, type HeardLedger } from '@sync/civic/living-consensus/claims';
import type { CivicCategory } from '@sync/shared';
import { toHeardTopic, type HeardTopic } from '@/lib/living-consensus/heard';
import { dbError, type AppError } from '@/server/http/errors';
import { readAllAfter } from './keyset-pages';

/** The longest page a heard read returns; a reader asks for what it prints. */
export const HEARD_PAGE_MAX = 100;

/** The newest heard topics of a scope, and how many it holds in all. */
export interface HeardPage {
  readonly topics: readonly HeardTopic[];
  /** Every topic heard in the scope: a head count, not the page's length. */
  readonly total: number;
}

/** The fleet's town ids and their names, memoised for one request. */
const townNames = cache(() =>
  ResultAsync.fromPromise(getDiscoveryTownNames(), (cause) => dbError('heard.towns', cause))
);

/**
 * The topics a scope takes: nationwide or one town (by the site's name), of every category or
 * of one. Null for a town the fleet does not watch: it has heard nothing, a read, not a failure.
 */
const filterOf = (
  names: ReadonlyMap<string, string>,
  town: string | null,
  category: CivicCategory | null
): HeardTopicFilter | null => {
  const slug = town === null ? undefined : [...names].find(([, name]) => name === town)?.[0];
  if (town !== null && slug === undefined) return null;
  return { slug, ...(category === null ? {} : { category }) };
};

/**
 * The newest heard topics of a scope (docs/SITE_BENTO_LIVE.md §2), nationwide or in one town, of
 * every category or of one, memoised for one request, with no head count: for a reader that
 * prints the topics and takes its counts elsewhere. A topic whose town the site cannot name is
 * left out; a summary carrying a contact detail is dropped. A failed read is a failure, never
 * "nothing heard".
 */
export const latestHeard = cache(
  (
    limit: number,
    town: string | null = null,
    category: CivicCategory | null = null
  ): ResultAsync<readonly HeardTopic[], AppError> =>
    townNames().andThen((names) => {
      const filter = filterOf(names, town, category);
      if (filter === null) return okAsync<readonly HeardTopic[], AppError>([]);
      const size = Math.min(Math.max(1, limit), HEARD_PAGE_MAX);
      return ResultAsync.fromPromise(getHeardTopicRowsPage(0, size - 1, filter), (cause) =>
        dbError('heard.topics', cause)
      ).map((rows) =>
        rows
          .map((row) => toHeardTopic(row, (id) => names.get(id) ?? null))
          .filter((topic): topic is HeardTopic => topic !== null)
      );
    })
);

/** How many topics a scope has heard in all, memoised for one request: a count, no rows read. */
const heardCount = cache(
  (town: string | null, category: CivicCategory | null): ResultAsync<number, AppError> =>
    townNames().andThen((names) => {
      const filter = filterOf(names, town, category);
      if (filter === null) return okAsync<number, AppError>(0);
      return ResultAsync.fromPromise(countHeardTopics(filter), (cause) =>
        dbError('heard.count', cause)
      );
    })
);

/**
 * The newest heard topics of a scope (`latestHeard`) with the scope's head count, read side by
 * side and memoised for one request. Either failing fails the page.
 */
export const heardTopics = cache(
  (
    limit: number,
    town: string | null = null,
    category: CivicCategory | null = null
  ): ResultAsync<HeardPage, AppError> =>
    ResultAsync.combine([
      latestHeard(limit, town, category),
      heardCount(town, category),
    ] as const).map(([topics, total]) => ({ topics, total }))
);

/**
 * The listening ledger (docs/HOME_VOTE_DESK.md "The claims"): every topic heard since the fleet
 * began, by town, category and day, its line running to today. One keyset walk over the topics
 * (`getHeardLedgerPage`), so a topic heard during the walk is never counted twice, memoised for
 * one request; a town the site cannot name counts in the total and in its day, never as a town.
 */
export const heardLedger = cache(
  (): ResultAsync<HeardLedger, AppError> =>
    townNames().andThen((names) =>
      ResultAsync.fromPromise(
        readAllAfter(getHeardLedgerPage, ({ created_at, id }): HeardCursor => ({ created_at, id })),
        (cause) => dbError('heard.ledger', cause)
      ).map((rows) =>
        tallyHeard(
          rows.map((row) => ({
            town: names.get(row.municipality_slug) ?? null,
            heardAt: row.created_at,
            category: row.category,
          })),
          new Date().toISOString().slice(0, 10)
        )
      )
    )
);

/**
 * How many topics each town has had heard, every topic since the fleet began: the ledger's
 * towns (`heardLedger`), so the two never disagree; a town the site cannot name is left out.
 */
export const heardTowns = cache(
  (): ResultAsync<ReadonlyMap<string, number>, AppError> =>
    heardLedger().map((ledger) => new Map(ledger.towns.map((town) => [town.key, town.count])))
);
