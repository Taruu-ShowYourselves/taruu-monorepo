import 'server-only';
import { OPENING_COPY, plainOf } from '@sync/civic/press/thesisBeats';
import type { Locale } from '@/lib/i18n';
import { OpeningLede, OpeningPlate } from '@/components/press/bento/opening';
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
 * breakdown floor, read only while the questions are open. The notched
 * opening's plate and its reminder print here, on the server, and the
 * spotlight sets them in its sheet: the plate under its stage, the reminder
 * under its head, its action secondary to the card's, the screen's one loud
 * control (§3.5).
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
      label={plainOf(OPENING_COPY[locale].headline)}
      plate={<OpeningPlate locale={locale} mark={3} />}
      lede={<OpeningLede locale={locale} area="lede" mark={4} tone="secondary" />}
    />
  );
}
