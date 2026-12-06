/**
 * The desk tabs' words, shared by the readable tabs (DeskTabs) and the canvas,
 * where the two desks are two places on the page. Pure: no React.
 */

import type { Locale } from '../i18n/config';
import { agree, type Count } from '../living-consensus/civic-format';
import type { BentoLink } from './Bento.copy';

export interface DeskTabsCopy {
  sectionLabel: string;
  tablistLabel: string;
  localTab: string;
  nationalTab: string;
  /** The councils' edition: its kicker and its standfirst while topics are open. */
  localKicker: string;
  localStandfirst: string;
  /** The head, as the record stands (docs/HOME_SHEETS.md §3.1); `*text*` is stressed, in one ink. */
  openHeadline: (count: Count) => string;
  noneOpen: string;
  latestState: (state: string) => string;
  /** The note: what the closed count counts, and the government's way to all of it. */
  closedLabel: string;
  nationalRecord: BentoLink;
}

export const DESK_TABS_COPY: Record<Locale, DeskTabsCopy> = {
  he: {
    sectionLabel: 'נושאי ההצבעה',
    tablistLabel: 'בחירת מהדורה',
    localTab: 'מועצות מקומיות',
    nationalTab: 'ממשלה',
    localKicker: 'המהדורה המקומית · THE CIVIC DESK',
    localStandfirst:
      'מה עומד להצבעה עכשיו בעיר שלכם. הנושאים נספרים בזמן אמת מתוך קבוצות הפייסבוק המקומיות.',
    openHeadline: (count) =>
      agree('he', count, {
        one: '*הצבעה אחת* פתוחה עכשיו.',
        other: `*${count.text} הצבעות* פתוחות עכשיו.`,
      }),
    noneOpen: 'אין כרגע הצבעה פתוחה.',
    latestState: (state) => `האחרונה: *${state}*`,
    closedLabel: 'הצבעות נסגרו ונשמרו ברשומה',
    nationalRecord: { label: 'לסדר היום של הכנסת', href: 'knesset' },
  },
  en: {
    sectionLabel: 'The open ballots',
    tablistLabel: 'Choose an edition',
    localTab: 'Local councils',
    nationalTab: 'Government',
    localKicker: 'The Local Edition · THE CIVIC DESK',
    localStandfirst:
      'What your city is voting on right now. Topics are counted in real time from the local Facebook groups.',
    openHeadline: (count) =>
      agree('en', count, {
        one: '*One vote* is open now.',
        other: `*${count.text} votes* are open now.`,
      }),
    noneOpen: 'Nothing is open right now.',
    latestState: (state) => `The latest: *${state}*`,
    closedLabel: 'votes closed and kept on the record',
    nationalRecord: { label: 'To the Knesset agenda', href: 'knesset' },
  },
};
