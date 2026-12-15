import 'server-only';
/**
 * The home's opening as the vote desk (docs/HOME_VOTE_DESK.md §5): picks the
 * deployment's source, reads the record's open ballots, and hands the desk
 * both as `DeskBallot`. The query flag
 * (`?demo=1` / `?demo=0`) is read on the client, so the page keeps its
 * incremental cache.
 */
import { deskTickAt } from '@sync/civic/living-consensus/demo-desk';
import type { Locale } from '@/lib/i18n';
import { deskSourceOf, recordDeskBallot } from '@/lib/vote-desk';
import { spotlightVotes } from '@/server/read/booth';
import { VoteDesk } from './VoteDesk';

export async function OpeningDesk({ locale }: { readonly locale: Locale }) {
  const source = deskSourceOf(
    undefined,
    process.env.HOME_DESK_SOURCE,
    process.env.NODE_ENV === 'production'
  );
  // Read whatever the configured source, so `?demo=0` on a demo deployment
  // still finds the record (one read a minute under the page's cache).
  const record = (await spotlightVotes()).map((votes) => votes.map(recordDeskBallot)).unwrapOr([]);
  const printedAt = Date.now();

  return (
    <VoteDesk
      locale={locale}
      configured={source}
      recordBallots={record}
      startTick={deskTickAt(printedAt)}
      printedAt={printedAt}
    />
  );
}
