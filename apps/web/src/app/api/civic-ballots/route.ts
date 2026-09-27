import { NextRequest } from 'next/server';
import { z } from 'zod';
import { MUNICIPALITIES } from '@sync/shared';
import { parse, respond } from '@/server/http/respond';
import { civicBallots } from '@/server/read/civic-ballots';

const QuerySchema = z.object({
  municipality: z.enum(MUNICIPALITIES),
});

/**
 * GET /api/civic-ballots?municipality=<name>
 *
 * The civic votes section's data for one municipality: its open ballots as
 * CivicBallots - summary, options in authoring order, source activity; never a
 * tally (docs/CIVIC_VOTES_SECTION.md §4). Public, so it is edge-cached per
 * municipality on the same window as /api/civic-scene.
 */
export async function GET(request: NextRequest) {
  const query = parse(QuerySchema, {
    municipality: request.nextUrl.searchParams.get('municipality') ?? undefined,
  });
  return respond(
    query.asyncAndThen(({ municipality }) =>
      civicBallots(municipality, Date.now()).map((ballots) => ({ municipality, ballots }))
    ),
    { cacheControl: 'public, s-maxage=30, stale-while-revalidate=30' }
  );
}
