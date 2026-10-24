import 'server-only';
import { revalidateTag, unstable_cache } from 'next/cache';
import { Result } from 'neverthrow';
import { logger } from '@/lib/logger';
import { internal, type AppError } from '@/server/http/errors';

/** What a shared reading's rows are, so a change to one can refresh every reading that holds it. */
export type RecordSubject = 'vote';

/** How a shared reading is kept. */
export interface SharedReading {
  /** How often the reading is refreshed, in seconds: a refresh interval, not a bound on its age. */
  readonly windowSeconds: number;
  /** What its rows are. */
  readonly carries: RecordSubject;
}

/**
 * The longest entry Next's data cache keeps when no custom cache handler is
 * set (`IncrementalCache.set`, next/dist/server/lib/incremental-cache): `next
 * dev` and `next start` refuse a longer one. OpenNext's handler on Workers
 * has no such limit.
 */
export const DATA_CACHE_ENTRY_LIMIT = 2 * 1024 * 1024;

/**
 * The length Next measures for a reading it is asked to keep: the reading
 * serialized inside `unstable_cache`'s FETCH entry, and that entry serialized
 * again.
 */
export function cacheEntryLength(value: unknown, revalidate: number): number {
  return JSON.stringify({
    kind: 'FETCH',
    data: { headers: {}, body: JSON.stringify(value), status: 200, url: '' },
    revalidate,
  }).length;
}

const readingTag = (name: string): string => `read:${name}`;
const subjectTag = (subject: RecordSubject): string => `carries:${subject}`;

/**
 * A public read every reader shares (docs/SITE_BENTO_LIVE.md §3).
 *
 * Next's data cache keeps one reading per name and arguments; on Workers
 * that is the OpenNext incremental cache (R2 behind a colo-local cache,
 * open-next.config.ts), so the reading is shared across isolates, not only
 * within one. Inside the window every reader gets the same reading; past
 * it, a request still gets that reading while one refresh runs behind it
 * (a page's ISR regeneration waits for the refresh instead), so a slow
 * database delays a refresh, never every reader. Only the first reading,
 * with nothing kept yet, waits on the database.
 *
 * A load that throws is never kept. A failed refresh leaves the reading
 * before it in place, so a reading can outlive its window while the
 * database is down; the caller's Result carries a failure only when there
 * is no reading at all.
 *
 * The reading is tagged by its name and by what it carries; Next attaches
 * both tags to every page that used it, so `refreshReadingsOf` reaches the
 * reading and those pages together.
 *
 * Only the raw read goes through it: what the value must survive is JSON
 * (rows, never a `Map` or a `Date`), and anything that depends on the time
 * of the render (a vote's state, `recordStateOf`) is derived after it. A
 * read shaped by its viewer never goes through it.
 *
 * What a load returns is measured as Next will measure it. A reading over
 * the data cache's entry limit is logged with its name and length: where
 * the limit holds, the reading is refused, and a refused refresh leaves the
 * reading before it in place, so the size is said rather than served stale
 * in silence (docs/SITE_BENTO_LIVE.md §3, the open record).
 */
export function sharedRead<Args extends unknown[], T>(
  name: string,
  reading: SharedReading,
  load: (...args: Args) => Promise<T>
): (...args: Args) => Promise<T> {
  const measured = async (...args: Args): Promise<T> => {
    const value = await load(...args);
    const length = cacheEntryLength(value, reading.windowSeconds);
    if (length > DATA_CACHE_ENTRY_LIMIT) {
      logger.error('A shared reading is longer than a data-cache entry may be', {
        reading: name,
        length,
        limit: DATA_CACHE_ENTRY_LIMIT,
      });
    }
    return value;
  };
  return unstable_cache(measured, ['shared-read', name], {
    revalidate: reading.windowSeconds,
    tags: [readingTag(name), subjectTag(reading.carries)],
  });
}

/**
 * Refresh every shared reading that carries `subject`, and the pages built
 * on them, at their next request rather than at their window: a moderation
 * hide takes the vote off the record now (docs/CACHE_PRODUCTION.md §4).
 *
 * It asks Next to record an invalidation in the tag cache; with none
 * configured (OpenNext's dummy) nothing is recorded and the readings keep
 * their windows. What this Result carries is Next refusing the call (outside
 * a request or a server action it has nowhere to record it, and throws); a
 * tag-cache write that fails after the call is the cache's to log, and the
 * readings then keep their windows too.
 */
export const refreshReadingsOf: (subject: RecordSubject) => Result<void, AppError> =
  Result.fromThrowable(
    (subject: RecordSubject) => revalidateTag(subjectTag(subject)),
    (cause) => internal(cause)
  );
