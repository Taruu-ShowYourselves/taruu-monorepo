import 'server-only';
import { ResultAsync } from 'neverthrow';
import { KNESSET_SCOPE } from '@sync/shared';
import {
  countHeardTopics,
  countKnessetItems,
  countPublicVotes,
  countWatchedSources,
  getDiscoveryTownNames,
  getHeardTopicRowsPage,
  getHeardTownSlugsPage,
  getVoteTownsPage,
} from '@/lib/supabase/db';
import { readAllPages } from '@/lib/supabase/pages';
import { toHeardTopic, type HeardTopic } from '@/lib/living-consensus/heard';
import { composeLedger, type Ledger } from '@/lib/living-consensus/ledger';
import { LEDGER } from '@/lib/living-consensus/params';
import { CLOSED_STATUSES as CLOSED } from '@/lib/living-consensus/closed';
import { dbError, type AppError } from '@/server/http/errors';
import { sharedRead } from './shared';

const DAY_MS = 86_400_000;

/** One reading of the ledger, taken at `now`. Throws if any read fails. */
async function readLedger(now: number): Promise<Ledger> {
  const weekIso = new Date(now - LEDGER.weekDays * DAY_MS).toISOString();
  const mapIso = new Date(now - LEDGER.mapDays * DAY_MS).toISOString();
  const [names, counts, weekSlugs, mapSlugs, closedOnMap, openNow, dispatchRows] =
    await Promise.all([
      getDiscoveryTownNames(),
      Promise.all([
        countHeardTopics({ sinceIso: weekIso }),
        countHeardTopics(),
        countPublicVotes(['active']),
        countPublicVotes(CLOSED),
        countKnessetItems(),
        countWatchedSources(),
      ]),
      readAllPages((from, to) => getHeardTownSlugsPage(from, to, weekIso)),
      readAllPages((from, to) => getHeardTownSlugsPage(from, to, mapIso)),
      readAllPages((from, to) =>
        getVoteTownsPage(from, to, { statuses: CLOSED, closedSinceIso: mapIso })
      ),
      readAllPages((from, to) => getVoteTownsPage(from, to, { statuses: ['active'] })),
      getHeardTopicRowsPage(0, LEDGER.dispatch - 1),
    ]);
  const [heardWeek, heardAll, votesOpen, votesClosed, knessetItems, sourcesWatched] = counts;
  const townOf = (slug: string) => names.get(slug) ?? null;
  const named = (slugs: readonly string[]) =>
    slugs.map(townOf).filter((town): town is string => town !== null);
  return composeLedger({
    at: new Date(now).toISOString(),
    counts: { heardWeek, heardAll, votesOpen, votesClosed, knessetItems, sourcesWatched },
    heardThisWeek: named(weekSlugs),
    heardOnMap: named(mapSlugs),
    closedOnMap,
    openNow,
    dispatch: dispatchRows
      .map((row) => toHeardTopic(row, townOf))
      .filter((topic): topic is HeardTopic => topic !== null),
    nationalScope: KNESSET_SCOPE,
  });
}

/**
 * One reading shared for the poll's length (`sharedRead`), so every reader
 * in that window (the home, /api/ledger, every visitor) prints the same one.
 * Its counts and towns are of votes, so a moderation hide refreshes it with
 * the record. A failed reading throws and is not kept.
 */
const cachedLedger = sharedRead(
  'ledger',
  { windowSeconds: LEDGER.pollSeconds, carries: 'vote' },
  () => readLedger(Date.now())
);

/** The live ledger (docs/SITE_BENTO_LIVE.md §3); a failed read is a failure. */
export const ledger = (): ResultAsync<Ledger, AppError> =>
  ResultAsync.fromPromise(cachedLedger(), (cause) => dbError('ledger.read', cause));
