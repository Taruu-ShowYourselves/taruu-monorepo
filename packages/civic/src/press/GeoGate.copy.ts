/**
 * The locality dialog's own words (GeoGate): the question a visitor meets
 * on their way into a municipal scope. The words it shares with the
 * locality desk - locate, confirm, the town field, the errors - are the
 * desk's (`LOCALITY_DESK_COPY`), read from there and never restated. Pure:
 * no React.
 */

import type { Locale } from '../i18n/config';

export interface GeoGateCopy {
  kicker: string;
  title: string;
  /** Why the question, and where the answer is kept: one line. */
  why: string;
  /** The town field's go: names what it does. */
  choose: string;
  /** The label over the towns offered at a tap. */
  picksKicker: string;
  /** The quiet way out, the same as Escape: stay quiet for the session. */
  notNow: string;
}

export const GEO_GATE_COPY: Record<Locale, GeoGateCopy> = {
  he: {
    kicker: 'מקומי קודם',
    title: 'באיזו רשות אתם גרים?',
    why: 'כך נציג קודם את מה שעל הפרק ביישוב שלכם. נזכור את הבחירה במכשיר הזה, והמיקום עצמו לא יוצא ממנו.',
    choose: 'בחרו',
    picksKicker: 'בחירה מהירה',
    notNow: 'לא עכשיו',
  },
  en: {
    kicker: 'Local first',
    title: 'Which town do you live in?',
    why: 'So what is on the table in your town comes first. We remember the choice on this device, and your location never leaves it.',
    choose: 'Choose',
    picksKicker: 'Quick picks',
    notNow: 'Not now',
  },
};
