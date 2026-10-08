/**
 * A town's card on the map (docs/SITE_BENTO_LIVE.md §4): its newest heard
 * topic, its latest closure and the way to its table. The counts and the
 * empty lines are said in the heard desk's and the record's own words.
 */

import type { Locale } from '../i18n/config';

export interface TownCardCopy {
  readonly heardLatest: string;
  readonly closedLatest: string;
  /** While the town's record is being read. */
  readonly reading: string;
  readonly table: (town: string) => string;
}

export const TOWN_CARD_COPY: Record<Locale, TownCardCopy> = {
  he: {
    heardLatest: 'נשמע לאחרונה',
    closedLatest: 'נסגרה לאחרונה',
    reading: 'קוראים את הרשומה של העיר',
    table: (town) => `ללוח של ${town}`,
  },
  en: {
    heardLatest: 'Heard most recently',
    closedLatest: 'Closed most recently',
    reading: "Reading the town's record",
    table: (town) => `To ${town}'s table`,
  },
};
