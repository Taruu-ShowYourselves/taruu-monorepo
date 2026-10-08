import 'server-only';
import type { Locale } from '@/lib/i18n';
import { mapReadings } from '@/server/read/map-readings';
import { IsraelMapDeskClient } from './IsraelMapDeskClient';

/**
 * The live map - the whole country's open ledger, drawn as the country.
 *
 * The standing answer to "and where is everyone else": every open municipal
 * topic, pinned to the town it belongs to on the same stylised outline (and
 * the same projection) the intro's signal map uses, so the two can never
 * disagree about where a town is.
 *
 * The readings are the request-memoised `mapReadings`, the read the home's
 * hero prints the country from too. The page revalidates every minute,
 * which is what "live" means here. A ledger that could not be read reaches
 * the sheet as null, and each tile says so.
 */
export async function IsraelMapDesk({ locale = 'he' }: { locale?: Locale }) {
  return <IsraelMapDeskClient locale={locale} readings={await mapReadings()} />;
}
