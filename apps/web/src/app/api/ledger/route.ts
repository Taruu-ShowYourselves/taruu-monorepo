import { respond } from '@/server/http/respond';
import { ledger } from '@/server/read/ledger';
import { LEDGER } from '@/lib/living-consensus/params';

/**
 * GET /api/ledger
 * The live ledger: the readout, the map's towns and the dispatch, from one
 * reading (docs/SITE_BENTO_LIVE.md §3). Public and aggregate-only; the edge
 * keeps it for the clients' own poll interval.
 */
export async function GET() {
  return respond(ledger(), {
    cacheControl: `public, s-maxage=${LEDGER.pollSeconds}, stale-while-revalidate=${LEDGER.pollSeconds * 4}`,
  });
}
