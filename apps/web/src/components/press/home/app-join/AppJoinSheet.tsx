import 'server-only';
import type { ResultAsync } from 'neverthrow';
import { APP_JOIN_COPY } from '@sync/civic/press/AppJoin.copy';
import { homeSectionAttr } from '@sync/civic/press/home-sections';
import { Sheet } from '@/components/press/bento/Sheet';
import { Tile } from '@/components/press/bento/Tile';
import { deskEdition } from '@/components/home/desk/desk-edition';
import type { Locale } from '@/lib/i18n';
import type { AppError } from '@/server/http/errors';
import { leadingVotes } from '@/server/read/booth';
import { municipalityCivicStatsRead } from '@/server/read/municipality-stats';
import { logWithheld } from '@/server/read/withheld';
import { JOIN_TITLE_ID, leadOf, scoreTableOf, type JoinReading } from './app-join';
import { JoinPanel } from './JoinPanel';
import styles from './AppJoin.module.css';

/** A read's value, or null where it failed: the failure logged, its part printed without it. */
const orNull = <T,>(read: ResultAsync<T, AppError>, name: string): Promise<T | null> =>
  read
    .mapErr((error) => {
      logWithheld('app-join', name, error);
      return error;
    })
    .unwrapOr(null);

/**
 * The home's closing section (docs/HOME_CANVAS_BUILD.md §4.6): the hero's
 * stone panel again, as the page's bookend - the words at the start edge,
 * and beside them, where the hero holds its live ballots, the app's lock
 * screen. A `solo` sheet whose one bare tile is the panel. It reads the
 * leading open ballots (`leadingVotes`) and every authority's score
 * (`municipalityCivicStatsRead`), both React-cached, and never the session:
 * the page keeps its one-minute cache, and the member's section is the
 * client's (`JoinPanel`). The app's code is the footer's, not this section's.
 */
export async function AppJoinSheet({ locale }: { readonly locale: Locale }) {
  const t = APP_JOIN_COPY[locale];
  const { printedAt } = deskEdition();
  const [leaders, stats] = await Promise.all([
    orNull(leadingVotes(), 'leadingVotes'),
    orNull(municipalityCivicStatsRead(), 'municipalityCivicStats'),
  ]);
  const reading: JoinReading = {
    lead: leaders === null ? null : leadOf(leaders),
    scores: stats === null ? null : scoreTableOf(stats),
  };

  return (
    <Sheet
      composition="solo"
      label={t.title}
      aria-labelledby={JOIN_TITLE_ID}
      data-section={homeSectionAttr('join')}
      className={styles.sheet}
    >
      <Tile area="main" kind="bare" mark={1} className={styles.panel}>
        <JoinPanel locale={locale} reading={reading} printedAt={printedAt} />
      </Tile>
    </Sheet>
  );
}
