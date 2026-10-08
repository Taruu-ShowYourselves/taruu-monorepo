import 'server-only';
import { cache } from 'react';
import { ResultAsync } from 'neverthrow';
import {
  countHeardTopics,
  getDiscoveryTownNames,
  getHeardTopicRowsPage,
  getHeardTownSlugsPage,
} from '@/lib/supabase/db';
import { readAllPages } from '@/lib/supabase/pages';
import { toHeardTopic, type HeardTopic } from '@/lib/living-consensus/heard';
import { dbError, type AppError } from '@/server/http/errors';

/** The longest page a heard read returns; a reader asks for what it prints. */
export const HEARD_PAGE_MAX = 100;

/** The newest heard topics of a scope, and how many it holds in all. */
export interface HeardPage {
  readonly topics: readonly HeardTopic[];
  /** Every topic heard in the scope: a head count, not the page's length. */
  readonly total: number;
}

const NOTHING_HEARD: HeardPage = { topics: [], total: 0 };

/** The fleet's town ids and their names, memoised for one request. */
const townNames = cache(() =>
  ResultAsync.fromPromise(getDiscoveryTownNames(), (cause) => dbError('heard.towns', cause))
);

/**
 * The newest heard topics (docs/SITE_BENTO_LIVE.md §2), nationwide or in
 * one town, with the scope's head count, memoised for one request. A topic
 * whose town the site cannot name is left out; a summary carrying a contact
 * detail is dropped. A failed read is a failure, never "nothing heard".
 */
export const heardTopics = cache(
  (limit: number, town: string | null = null): ResultAsync<HeardPage, AppError> =>
    townNames().andThen((names) => {
      const slug =
        town === null ? undefined : [...names].find(([, name]) => name === town)?.[0];
      // A town the fleet does not watch has heard nothing; that is a read, not a failure.
      if (town !== null && slug === undefined) {
        return ResultAsync.fromSafePromise(Promise.resolve(NOTHING_HEARD));
      }
      const size = Math.min(Math.max(1, limit), HEARD_PAGE_MAX);
      return ResultAsync.fromPromise(
        Promise.all([getHeardTopicRowsPage(0, size - 1, { slug }), countHeardTopics({ slug })]),
        (cause) => dbError('heard.topics', cause)
      ).map(([rows, total]) => ({
        topics: rows
          .map((row) => toHeardTopic(row, (id) => names.get(id) ?? null))
          .filter((topic): topic is HeardTopic => topic !== null),
        total,
      }));
    })
);

/**
 * How many topics each town has had heard, every topic since the fleet
 * began; a town the site cannot name is left out.
 */
export const heardTowns = cache(
  (): ResultAsync<ReadonlyMap<string, number>, AppError> =>
    townNames().andThen((names) =>
      ResultAsync.fromPromise(
        readAllPages((from, to) => getHeardTownSlugsPage(from, to)),
        (cause) => dbError('heard.towns.counts', cause)
      ).map((slugs) =>
        slugs.reduce((counts, slug) => {
          const town = names.get(slug);
          return town ? counts.set(town, (counts.get(town) ?? 0) + 1) : counts;
        }, new Map<string, number>())
      )
    )
);
