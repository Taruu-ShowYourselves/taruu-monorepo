import 'server-only';
import { cache } from 'react';
import { getCardArtByVoteIds } from '@/lib/supabase/db';
import { activeVotes } from './active-votes';

/**
 * Card-art plates for every active vote, memoised for one request.
 *
 * Three desks print off the same ledger - the civic desk, the national desk
 * and the intro's decorative backdrop - and each used to issue its own
 * `getCardArtByVoteIds` query for its own slice of ids. `cache` keys on
 * arguments, so memoising the per-ids helper directly would still open one
 * entry per caller; this read is argument-free on purpose, derives the ids
 * from the shared ledger, and every desk takes its plates out of the one map.
 *
 * Plates are decoration, not record: when the ledger cannot be read there is
 * no plate to print (the desks say the ledger could not be read), and the
 * underlying helper degrades to an empty map on its own failure.
 */
export const activeVoteCardArt = cache(async () =>
  (await activeVotes()).match(
    (votes) => getCardArtByVoteIds(votes.map((v) => v.id)),
    () => new Map<string, never>()
  )
);
