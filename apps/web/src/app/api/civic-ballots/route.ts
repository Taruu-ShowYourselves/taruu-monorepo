import { NextRequest } from 'next/server';
import { z } from 'zod';
import { BALLOT_SCOPES } from '@sync/shared';
import { parse, respond } from '@/server/http/respond';
import { civicBallots } from '@/server/read/civic-ballots';

const QuerySchema = z.object({
  municipality: z.enum(BALLOT_SCOPES),
});

/**
 * GET /api/civic-ballots?municipality=<scope>
 *
 * The open ballots of one scope - a municipality, or the Knesset for the
 * national desk - as CivicBallots: summary, options in authoring order, source
 * activity; never a tally (docs/CIVIC_VOTES_SECTION.md §4). Public, so it is edge-cached per
 * scope on the same window as /api/civic-scene.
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
