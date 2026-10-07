import 'server-only';
import type { Locale } from '@/lib/i18n';
import { BENTO_COPY } from '@sync/civic/press/Bento.copy';
import { mapReadings } from '@/server/read/map-readings';
import { IsraelMapDeskClient } from './IsraelMapDeskClient';
import styles from './IsraelMapDesk.module.css';

/**
 * The live map - the whole country's open ledger, drawn as the country.
 *
 * Sits right below the locality desk: the reader has just told the paper
 * where they live, and this is the standing answer to "and where is everyone
 * else" - every open municipal topic, pinned to the town it belongs to on
 * the same stylised outline (and the same projection) the intro's signal map
 * uses, so the two can never disagree about where a town is. The paper's
 * weather map, one viewport tall.
 *
 * The readings are the request-memoised `mapReadings`, the read the home's
 * hero prints the country from too. The page revalidates every minute,
 * which is what "live" means here.
 */
export async function IsraelMapDesk({ locale = 'he' }: { locale?: Locale }) {
  const map = await mapReadings();
  // An unreadable ledger is said in words, never drawn as an empty country.
  if (map === null) return <p className={styles.unreadable}>{BENTO_COPY[locale].unreadable}</p>;
  return <IsraelMapDeskClient locale={locale} pins={map.pins} stats={map.stats} />;
}
