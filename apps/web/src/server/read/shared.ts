import 'server-only';
import { unstable_cache } from 'next/cache';

/**
 * A public read every reader shares (docs/SITE_BENTO_LIVE.md §3).
 *
 * Next's data cache keeps one reading per name and arguments; on Workers
 * that is the OpenNext incremental cache (R2 behind a colo-local cache,
 * open-next.config.ts), so the reading is shared across isolates, not only
 * within one. `windowSeconds` is how often a reading is refreshed, not a
 * bound on its age: inside the window every reader gets the same reading;
 * past it, a request still gets that reading while one refresh runs behind
 * it (a page's ISR regeneration waits for the refresh instead), so a slow
 * database delays a refresh, never every reader. Only the first reading,
 * with nothing kept yet, waits on the database.
 *
 * A load that throws is never kept. A failed refresh leaves the reading
 * before it in place, so a reading can outlive its window while the
 * database is down; the caller's Result carries a failure only when there
 * is no reading at all.
 *
 * Only the raw read goes through it: what the value must survive is JSON
 * (rows, never a `Map` or a `Date`), and anything that depends on the time
 * of the render (a vote's state, `recordStateOf`) is derived after it. A
 * read shaped by its viewer never goes through it.
 */
export function sharedRead<Args extends unknown[], T>(
  name: string,
  windowSeconds: number,
  load: (...args: Args) => Promise<T>
): (...args: Args) => Promise<T> {
  return unstable_cache(load, ['shared-read', name], {
    revalidate: windowSeconds,
    tags: [`read:${name}`],
  });
}
