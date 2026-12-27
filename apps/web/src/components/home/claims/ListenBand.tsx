import 'server-only';
import { CIVIC_CATEGORY_LABELS, type CivicCategory } from '@sync/shared';
import { countOf } from '@sync/civic/living-consensus/civic-format';
import type { HeardLedger } from '@sync/civic/living-consensus/claims';
import type { HeardTopic } from '@sync/civic/living-consensus/heard';
import { LISTEN_SECTION_COPY } from '@sync/civic/press/ListenSection.copy';
import { ListenStage } from '@/components/home/listen/ListenStage';
import { MyDeskLink } from '@/components/home/listen/MyDeskLink';
import { EXAMPLES_PER_CATEGORY, listenStageOf } from '@/components/home/listen/listen-model';
import type { Locale } from '@/lib/i18n';
import { heardLedger, latestHeard } from '@/server/read/heard-topics';
import { logWithheld } from '@/server/read/withheld';
import band from './Band.module.css';
import styles from './ListenBand.module.css';

const HEADLINE_ID = 'claim-listen';

/**
 * Each heard category's latest topics, read one category at a time (`latestHeard`, no head
 * count: the ledger has the counts); a category whose read failed is missing, so its panel
 * prints its count without examples.
 */
const examplesOf = async (
  ledger: HeardLedger
): Promise<ReadonlyMap<CivicCategory, readonly HeardTopic[]>> => {
  const pages = await Promise.all(
    ledger.categories.map(({ key }) =>
      latestHeard(EXAMPLES_PER_CATEGORY, null, key).match(
        (topics) => [[key, topics] as const],
        (error) => {
          logWithheld('claim-listen', 'latestHeard', error, { category: key });
          return [];
        }
      )
    )
  );
  return new Map(pages.flat());
};

/**
 * The listening section (docs/HOME_CANVAS_BUILD.md §4.3; boards `Listen-D` → `Listen-B`): the
 * headline and how much was heard where, then the phrases and the town map with the panel of the
 * selection, and the door to the reader's desk. The ledger (`heardLedger`) gives the totals, the
 * towns with their leading categories and the categories' shares; each category's examples are
 * its latest topics (`latestHeard`). The reads stay here; the island holds the selection.
 *
 * A failed ledger withholds the whole section (`logWithheld`): its claim stands on what was
 * heard, so without the ledger it does not print and the page closes over it. A ledger with
 * nothing heard says so. No figure is invented: every count and share is the ledger's.
 */
export async function ListenBand({ locale }: { readonly locale: Locale }) {
  const t = LISTEN_SECTION_COPY[locale];
  const read = await heardLedger();
  if (read.isErr()) return logWithheld('claim-listen', 'heardLedger', read.error);
  const ledger = read.value;
  const model =
    ledger.total > 0
      ? listenStageOf({
          ledger,
          examples: await examplesOf(ledger),
          labelOf: (category) => CIVIC_CATEGORY_LABELS[category][locale],
          locale,
          now: Date.now(),
        })
      : null;

  const heading = (
    <div className={styles.head}>
      <h2 id={HEADLINE_ID} className={band.headline}>
        {t.headline}
      </h2>
      {ledger.total > 0 ? (
        <p className={styles.heard}>
          {t.heard(countOf(ledger.total, locale), countOf(ledger.towns.length, locale))}
        </p>
      ) : null}
    </div>
  );

  return (
    <section
      className={`${band.band} ${band.paper} ${styles.section}`}
      aria-labelledby={HEADLINE_ID}
    >
      {model !== null ? (
        <ListenStage locale={locale} heading={heading} model={model} />
      ) : (
        <div className={styles.still}>
          {heading}
          <p className={band.empty}>{t.nothingHeard}</p>
          <MyDeskLink locale={locale} label={t.desk} />
        </div>
      )}
    </section>
  );
}
