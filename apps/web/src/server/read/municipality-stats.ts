import 'server-only';
import { cache } from 'react';
import { ResultAsync } from 'neverthrow';
import type { MunicipalityCivicStats } from '@sync/shared/contracts';
import { getMunicipalityCivicStats } from '@/lib/supabase/db';
import { dbError, type AppError } from '@/server/http/errors';

/**
 * Every municipality's civic stats as a Result, memoised for one request: a
 * panel that prints them says it could not read them when the read fails,
 * never that no authority exists (docs/SITE_BENTO_LIVE.md §2).
 */
export const municipalityCivicStatsRead = cache(
  (): ResultAsync<MunicipalityCivicStats[], AppError> =>
    ResultAsync.fromPromise(getMunicipalityCivicStats(), (cause) =>
      dbError('municipalityCivicStats.read', cause)
    )
);

/**
 * Every municipality's civic stats, memoised for the lifetime of one request.
 *
 * The desk's municipality dial reads all of them at once - a reader spinning
 * the dial must not wait on a fetch per city - and more than one desk on the
 * page may want the same list, so the read collapses to a single RPC.
 *
 * Degrades to an empty list rather than throwing: the dial steers the desk
 * and claims no count of its own when it is empty, and a build-time
 * prerender with no service-role key (#39) prints a desk with no dial, not
 * a failed page.
 */
export const municipalityCivicStats = cache(
  (): Promise<MunicipalityCivicStats[]> => municipalityCivicStatsRead().unwrapOr([])
);
