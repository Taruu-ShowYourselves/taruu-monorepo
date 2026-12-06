import 'server-only';
import type { Locale } from '@/lib/i18n';
import { bentoFigures } from '@/server/read/bento-figures';
import { spotlightVotes } from '@/server/read/booth';
import { openBreakdownFloor } from '@/server/read/vote-breakdown';
import { VoteSpotlight } from './VoteSpotlight';

/**
 * The home's opening (docs/HOME_SPOTLIGHT.md §3.1, §3.3): the server's
 * three reads, each React-cached, handed to the spotlight whole, so the
 * first paint prints the first vote in the spotlight with every figure at
 * its value: the ranked open votes (`spotlightVotes`, the booth's read at
 * the spotlight's length), the edition's open count (the ledger's), and the
 * breakdown floor, read only while the questions are open.
 */
export async function OpeningSpotlight({ locale }: { readonly locale: Locale }) {
  const [figures, votes, floor] = await Promise.all([
    bentoFigures(),
    spotlightVotes(),
    openBreakdownFloor(),
  ]);
  return (
    <VoteSpotlight
      locale={locale}
      votes={votes.unwrapOr(null)}
      open={figures.openVotes}
      floor={floor}
    />
  );
}
