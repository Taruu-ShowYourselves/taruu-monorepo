/**
 * The desk tabs' words, shared by the readable tabs (DeskTabs) and the canvas,
 * where the two desks are two places on the page. Pure: no React.
 */

import type { Locale } from '../i18n/config';

export interface DeskTabsCopy {
  sectionLabel: string;
  tablistLabel: string;
  localTab: string;
  nationalTab: string;
}

export const DESK_TABS_COPY: Record<Locale, DeskTabsCopy> = {
  he: {
    sectionLabel: 'נושאי ההצבעה',
    tablistLabel: 'בחירת מהדורה',
    localTab: 'מועצות מקומיות',
    nationalTab: 'ממשלה',
  },
  en: {
    sectionLabel: 'The open ballots',
    tablistLabel: 'Choose an edition',
    localTab: 'Local councils',
    nationalTab: 'Government',
  },
};
