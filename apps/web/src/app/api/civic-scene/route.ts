import { NextRequest } from 'next/server';
import { z } from 'zod';
import { MUNICIPALITIES } from '@sync/shared';
import { parse, respond } from '@/server/http/respond';
import { civicSceneVotes } from '@/server/read/civic-scene';

const QuerySchema = z.object({
  municipality: z.enum(MUNICIPALITIES),
});

/**
 * GET /api/civic-scene?municipality=<name>
 *
 * The Living Consensus field's data for one municipality: its open, public
 * topics as SceneVotes (no ballot data). Public and aggregate-only, so it is
 * edge-cached per municipality on the same 30 s window as /api/votes. The
 * stale window is short too: the live field re-reads this, and a scene may
 * be at most one fresh plus one stale window old (≤ 60 s).
 */
export async function GET(request: NextRequest) {
  const query = parse(QuerySchema, {
    municipality: request.nextUrl.searchParams.get('municipality') ?? undefined,
  });
  return respond(
    query.asyncAndThen(({ municipality }) =>
      civicSceneVotes(municipality).map((votes) => ({ municipality, votes }))
    ),
    { cacheControl: 'public, s-maxage=30, stale-while-revalidate=30' }
  );
}
