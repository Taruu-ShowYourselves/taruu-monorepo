import 'server-only';
import { cache } from 'react';
import { countRegisteredUsers } from '@/lib/supabase/db';
import { bentoFiguresOf, type BentoFigures } from '@/lib/home-bento';
import { activeVotes } from './active-votes';
import { municipalityCivicStats } from './municipality-stats';

/**
 * The bento's figures (docs/HOME_BENTO_STUDY.md §4.3), memoised for one
 * request. It opens no query of its own for the ledger or the dial: both are
 * the desks' cached reads, so a bento page under the desks pays for each
 * once. The registration count is the one read the desks do not make; like
 * the others it degrades rather than throws, to a withheld figure.
 */
export const bentoFigures = cache(async (): Promise<BentoFigures> => {
  const [ledger, stats, registered] = await Promise.all([
    activeVotes(),
    municipalityCivicStats(),
    countRegisteredUsers().catch(() => null),
  ]);
  const votes = ledger.isOk() ? ledger.value : null;
  return bentoFiguresOf({ votes, stats, registered });
});
