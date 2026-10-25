import 'server-only';
import { cache } from 'react';
import { countRegisteredUsers } from '@/lib/supabase/db';
import { bentoFiguresOf, type BentoFigures } from '@/lib/home-bento';
import { municipalityCivicStats } from './municipality-stats';
import { openIndex } from './open-record';

/**
 * The bento's figures (docs/HOME_BENTO_STUDY.md §4.3), memoised for one
 * request. It opens no query of its own for the open votes or the dial: it
 * reads the open index and the dial's read, both memoised for the request,
 * so a page that prints them elsewhere pays for each once. The registration
 * count is the one read the other surfaces do not make; like the others it
 * degrades rather than throws, to a withheld figure.
 */
export const bentoFigures = cache(async (): Promise<BentoFigures> => {
  const [index, stats, registered] = await Promise.all([
    openIndex(),
    municipalityCivicStats(),
    countRegisteredUsers().catch(() => null),
  ]);
  const votes = index.isOk() ? index.value : null;
  return bentoFiguresOf({ votes, stats, registered });
});
