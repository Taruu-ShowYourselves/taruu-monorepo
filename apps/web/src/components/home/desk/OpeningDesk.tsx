import 'server-only';
/**
 * The home's vote desk (docs/HOME_VOTE_DESK.md §5): the page's edition
 * (`deskEdition`, shared with the hero), and the record's open ballots
 * handed to the desk as `DeskBallot`.
 */
import type { Locale } from '@/lib/i18n';
import { recordDeskBallot } from '@/lib/vote-desk';
import { spotlightVotes } from '@/server/read/booth';
import { deskEdition } from './desk-edition';
import { VoteDesk } from './VoteDesk';

export function OpeningDesk({ locale }: { readonly locale: Locale }) {
  const edition = deskEdition();
  // The record's read starts here and is handed on in flight: the demo
  // never waits on it, and the record suspends on it (VoteDesk).
  const record = spotlightVotes()
    .map((votes) => votes.map(recordDeskBallot))
    .unwrapOr([]);

  return (
    <VoteDesk
      locale={locale}
      configured={edition.source}
      recordBallots={record}
      startTick={edition.startTick}
      printedAt={edition.printedAt}
    />
  );
}
