import { NextRequest } from 'next/server';
import { z } from 'zod';
import { MUNICIPALITIES } from '@sync/shared';
import { parse, respond } from '@/server/http/respond';
import { townCard } from '@/server/read/town-card';
import { LEDGER } from '@/lib/living-consensus/params';

const QuerySchema = z.object({
  // A town the site names; any other name is a bad request, not an empty card.
  name: z.string().refine((name) => (MUNICIPALITIES as readonly string[]).includes(name)),
});

/**
 * GET /api/ledger/town?name=
 * One town's card on the map (docs/SITE_BENTO_LIVE.md §4): its newest heard
 * topic, its latest closure and how many of each it holds. Public and
 * aggregate-only; the edge keeps it as long as the ledger it sits on.
 */
export async function GET(request: NextRequest) {
  const query = parse(QuerySchema, { name: request.nextUrl.searchParams.get('name') ?? undefined });
  return respond(query.asyncAndThen(({ name }) => townCard(name)), {
    cacheControl: `public, s-maxage=${LEDGER.pollSeconds}, stale-while-revalidate=${LEDGER.pollSeconds * 4}`,
  });
}
