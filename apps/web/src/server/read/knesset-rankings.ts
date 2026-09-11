import 'server-only';
import { cache } from 'react';
import { getKnessetRankingsByVoteIds } from '@/lib/supabase/db';
import { activeVotesWithOptions } from './active-votes';

/**
 * Editorial rankings for every active Knesset vote, memoised for one request.
 *
 * Same shape and same reasoning as `activeVoteCardArt`: argument-free so that
 * every surface on a page shares one entry rather than opening a cache entry
 * per caller, ids derived from the shared ledger, and degrading to an empty
 * map rather than failing the render - a national desk with no curated
 * headlines still prints, it just falls back to the split citation.
 */
export const activeKnessetRankings = cache(async () => {
  const votes = await activeVotesWithOptions();
  return getKnessetRankingsByVoteIds(votes.map((v) => v.id)).catch(
    () => new Map()
  );
});
