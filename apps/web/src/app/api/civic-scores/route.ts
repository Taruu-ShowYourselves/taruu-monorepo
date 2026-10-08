import { ResultAsync } from 'neverthrow';
import { respond } from '@/server/http/respond';
import { governmentStats } from '@/server/read/government';
import { municipalityCivicStats } from '@/server/read/municipality-stats';

/**
 * GET /api/civic-scores
 *
 * The civic scores the score chapter stands on: the government's stats
 * (null before the first roster sync; a failed read is the route's error,
 * never null) and every authority's, as the desk's
 * dial and the thesis stage read them server-side. Public aggregates, so it
 * is edge-cached on the same window as /api/civic-ballots.
 */
export async function GET() {
  return respond(
    ResultAsync.combine([
      governmentStats(),
      ResultAsync.fromSafePromise(municipalityCivicStats()),
    ]).map(([gov, authorities]) => ({ gov, authorities })),
    { cacheControl: 'public, s-maxage=30, stale-while-revalidate=30' }
  );
}
