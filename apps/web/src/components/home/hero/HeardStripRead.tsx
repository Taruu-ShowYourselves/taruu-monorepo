import 'server-only';
import { CIVIC_CATEGORY_LABELS, type CivicCategory } from '@sync/shared';
import { familyOf } from '@sync/civic/living-consensus/category-series';
import type { HeardTopic } from '@sync/civic/living-consensus/heard';
import type { Locale } from '@/lib/i18n';
import { heardLedger, latestHeard } from '@/server/read/heard-topics';
import { logWithheld } from '@/server/read/withheld';
import { EXAMPLES_PER_CATEGORY } from '../listen/listen-model';
import { heardStripOf } from './heard-strip';
import { HeardStripView } from './HeardStripView';

/**
 * The hero's strip of what is heard, read (heard-strip.ts): the listening ledger
 * (`heardLedger`) and the latest topics of each category that wears a family (`latestHeard`,
 * the listening section's own reads, so a page that prints both pays for them once). A failed
 * ledger withholds the strip and logs it; a category whose topics failed keeps its share of the
 * bar and quotes nothing; nothing to quote prints nothing.
 */
export async function HeardStripRead({ locale }: { readonly locale: Locale }) {
  const read = await heardLedger();
  if (read.isErr()) return logWithheld('opening-hero', 'heardLedger', read.error);
  const ledger = read.value;
  const pages = await Promise.all(
    ledger.categories
      .filter(({ key }) => familyOf(key) !== null)
      .map(({ key }) =>
        latestHeard(EXAMPLES_PER_CATEGORY, null, key).match(
          (topics): (readonly [CivicCategory, readonly HeardTopic[]])[] => [[key, topics]],
          (error) => {
            logWithheld('opening-hero', 'latestHeard', error, { category: key });
            return [];
          }
        )
      )
  );
  const strip = heardStripOf({
    ledger,
    examples: new Map(pages.flat()),
    labelOf: (category) => CIVIC_CATEGORY_LABELS[category][locale],
    perTheme: EXAMPLES_PER_CATEGORY,
  });
  return strip === null ? null : <HeardStripView locale={locale} strip={strip} />;
}
