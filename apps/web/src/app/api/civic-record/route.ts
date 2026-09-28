import { NextRequest } from 'next/server';
import { z } from 'zod';
import { BALLOT_SCOPES } from '@sync/shared';
import { composeRecord } from '@/lib/living-consensus/closed';
import { parse, respond } from '@/server/http/respond';
import { closedBallots } from '@/server/read/closed-ballots';

const QuerySchema = z.object({
  municipality: z.enum(BALLOT_SCOPES),
});

/**
 * GET /api/civic-record?municipality=<scope>
 *
 * What one scope - a municipality, or the Knesset - decided: its ballots closed
 * within the record's window as a ClosedRecord - the counts, then the latest
 * closures with their final results in authoring order
 * (docs/CIVIC_VOTES_SECTION.md §3, the closed-ballot exception). Public,
 * edge-cached per scope like /api/civic-ballots.
 */
export async function GET(request: NextRequest) {
  const query = parse(QuerySchema, {
    municipality: request.nextUrl.searchParams.get('municipality') ?? undefined,
  });
  return respond(
    query.asyncAndThen(({ municipality }) =>
      closedBallots(municipality, Date.now()).map((ballots) => ({
        municipality,
        record: composeRecord(ballots),
      }))
    ),
    { cacheControl: 'public, s-maxage=30, stale-while-revalidate=30' }
  );
}
