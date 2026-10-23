import { NextRequest } from 'next/server';
import { z } from 'zod';
import { parse, respond } from '@/server/http/respond';
import { voteBreakdown } from '@/server/read/vote-breakdown';

const ParamsSchema = z.object({ id: z.string().uuid() });

interface RouteParams {
  params: Promise<{ id: string }>;
}

/**
 * GET /api/votes/[id]/breakdown
 * A vote's breakdowns (docs/LIVE_TALLY.md §4.4): released counters only, and
 * only the cells of the rows that print. Public and aggregate-only, and never
 * stored on the way, so a takedown takes it at the next request.
 */
export async function GET(_request: NextRequest, { params }: RouteParams) {
  const query = parse(ParamsSchema, await params);
  return respond(
    query.asyncAndThen(({ id }) => voteBreakdown(id)),
    { cacheControl: 'no-store' }
  );
}
