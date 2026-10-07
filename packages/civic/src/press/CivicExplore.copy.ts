/**
 * The full index's words (/explore, docs/SITE_BENTO.md §5 Civic). The page
 * title, standfirst, the section index and the pulse figures' labels moved
 * here from the page and its pulse strip unchanged; the bento adds the
 * opening's name, the withheld label and the flat-week line.
 */

import type { Locale } from '../i18n/config';

export interface ExploreRailEntry {
  /** DOM id of the target section (no leading #). */
  readonly id: string;
  readonly label: string;
}

export interface CivicExploreCopy {
  readonly kicker: string;
  readonly headline: string;
  readonly headlineRed: string;
  readonly standfirst: string;
  readonly railItems: readonly ExploreRailEntry[];
  readonly openingLabel: string;
  readonly registeredLabel: string;
  readonly activeVotesLabel: string;
  readonly municipalitiesLabel: string;
  readonly fundLabel: string;
  readonly growthKicker: string;
  readonly growthMore: string;
  readonly growthLess: string;
  readonly growthFlat: string;
  readonly withheld: string;
  /** The map tile's notch. */
  readonly mapKicker: string;
}

export const CIVIC_EXPLORE_COPY: Record<Locale, CivicExploreCopy> = {
  he: {
    kicker: 'המפתח · THE FULL INDEX',
    headline: 'סדר היום',
    headlineRed: 'המלא.',
    standfirst:
      'כל מה שמודפס במערכת - כל הצבעה חיה, כל דסק מקומי, כל שקל בקרן - בעמוד אחד. מסודר לפי מה שאתם מחפשים, לא לפי מבנה האתר.',
    railItems: [
      { id: 'now-deciding', label: 'חי' },
      { id: 'muni-index', label: 'רשויות' },
      { id: 'knesset-strip', label: 'כנסת' },
      { id: 'money-desk', label: 'הכסף' },
      { id: 'mechanism', label: 'המנגנון' },
      { id: 'act-now', label: 'הצטרפות' },
    ],
    openingLabel: 'סדר היום המלא',
    registeredLabel: 'אזרחים רשומים',
    activeVotesLabel: 'הצבעות פעילות',
    municipalitiesLabel: 'רשויות על הלוח',
    fundLabel: 'בקרן האזרחית',
    growthKicker: 'השבוע מול השבוע שעבר',
    growthMore: 'יותר מצביעים מבשבוע שעבר',
    growthLess: 'פחות מצביעים מבשבוע שעבר',
    growthFlat: 'אותו מספר מצביעים כמו בשבוע שעבר',
    withheld: 'בהכנה',
    mapKicker: 'נושאים פתוחים לפי רשות',
  },
  en: {
    kicker: 'The key · THE FULL INDEX',
    headline: 'The agenda,',
    headlineRed: 'in full.',
    standfirst:
      'Everything the desk prints - every live vote, every local desk, every shekel in the fund - on one page. Ordered by what you are looking for, not by the site structure.',
    railItems: [
      { id: 'now-deciding', label: 'Live' },
      { id: 'muni-index', label: 'Municipalities' },
      { id: 'knesset-strip', label: 'Knesset' },
      { id: 'money-desk', label: 'The money' },
      { id: 'mechanism', label: 'The mechanism' },
      { id: 'act-now', label: 'Join' },
    ],
    openingLabel: 'The agenda in full',
    registeredLabel: 'Registered citizens',
    activeVotesLabel: 'Active votes',
    municipalitiesLabel: 'Municipalities on the board',
    fundLabel: 'In the civic fund',
    growthKicker: 'This week against last',
    growthMore: 'More voters than last week',
    growthLess: 'Fewer voters than last week',
    growthFlat: 'The same number of voters as last week',
    withheld: 'pending',
    mapKicker: 'Open topics by municipality',
  },
};
