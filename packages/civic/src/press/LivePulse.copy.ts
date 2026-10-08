/**
 * The live pulse (docs/SITE_BENTO_LIVE.md §7): the dashboard the bar opens
 * from any page with `#live-dashboard`, the legacy masthead's door brought
 * back. It prints the same ledger reading as the home, so its words name
 * only the frame; the figures, the map and the dispatch say the rest in the
 * ledger's own words.
 */

import type { Locale } from '../i18n/config';
import { agree, type Count } from '../living-consensus/civic-format';

export interface LivePulseCopy {
  readonly kicker: string;
  readonly titleLead: string;
  readonly titleEm: string;
  /** What the dialog holds, for its accessible description and its standfirst. */
  readonly description: string;
  /** The clock beside the title, and how often the record is read. */
  readonly clockCaption: (seconds: Count) => string;
  readonly close: string;
}

export const LIVE_PULSE_COPY: Record<Locale, LivePulseCopy> = {
  he: {
    kicker: 'דופק חי · LIVE CIVIC PULSE',
    titleLead: 'מה קורה עכשיו,',
    titleEm: 'בזמן אמת.',
    description:
      'הרשומה החיה: מה נשמע בערים, מה נסגר ומה פתוח להצבעה, באותה קריאה שעמוד הבית מדפיס.',
    clockCaption: (seconds) =>
      agree('he', seconds, {
        one: 'שעון ישראל · הרשומה נקראת כל שנייה',
        other: `שעון ישראל · הרשומה נקראת כל ${seconds.text} שניות`,
      }),
    close: 'סגירה',
  },
  en: {
    kicker: 'LIVE CIVIC PULSE',
    titleLead: 'What is happening now,',
    titleEm: 'in real time.',
    description:
      'The live record: what is heard in the towns, what closed and what is open to vote, in the same reading the home prints.',
    clockCaption: (seconds) =>
      agree('en', seconds, {
        one: 'Israel time · the record is read every second',
        other: `Israel time · the record is read every ${seconds.text} seconds`,
      }),
    close: 'Close',
  },
};
