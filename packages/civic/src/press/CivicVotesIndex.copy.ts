/**
 * The votes index and the archive in the bento (docs/SITE_BENTO.md §5, §6).
 * The hero's lines live here because both of the index's sheets read them
 * (the list's count names the hero's edition and filter); the list and the
 * archive components keep their own. Beyond that, this module carries only
 * what the compositions add: the sheets' names, the live counts' labels, the
 * states a count can be in, and the empty edition once voting is open.
 */

import type { Locale } from '../i18n/config';

/** The index's opening: its heading, its edition and its filter. */
export interface VotesHeroCopy {
  readonly kicker: string;
  readonly nationwide: string;
  readonly headingLead: string;
  readonly headingEm: string;
  readonly deck: string;
  readonly bylineDesk: string;
  readonly bylineVerified: string;
  readonly bylineLive: string;
  readonly editionLabel: string;
  readonly editionAria: string;
  readonly myMunicipality: string;
  readonly scoutLabel: string;
  readonly scoutPlaceholder: string;
  readonly scoutNoOptions: string;
  readonly deskLink: string;
  readonly filterLabel: string;
  readonly filterAria: string;
  readonly filterAll: string;
  readonly filterActive: string;
  readonly filterEnded: string;
  readonly filterPending: string;
}

export interface VotesIndexCopy {
  /** The list band's accessible name. */
  readonly listLabel: string;
  /** Read after the list's live count: what it counts. */
  readonly countLabel: string;
  /** A count still being read. */
  readonly loading: string;
  /** A count the read could not return. */
  readonly notLoaded: string;
  readonly trustKicker: string;
  /** The way from the open votes to the closed ones. */
  readonly archiveCta: string;
  /** The empty edition once voting is open nationally. */
  readonly emptyKickerLive: string;
  readonly emptyTextLive: string;
  readonly emptyEnded: string;
  readonly emptyPending: string;
}

export interface ArchiveIndexCopy {
  readonly metaTitle: string;
  readonly metaDescription: string;
  readonly kicker: string;
  readonly headingLead: string;
  readonly headingEm: string;
  /** What the record holds, said as it is: no outcome it does not carry. */
  readonly deck: string;
  /** Read after the count of closed votes. */
  readonly closedLabel: string;
  /** Read after the count of authorities with a closed record. */
  readonly authoritiesLabel: string;
  readonly recordsTitle: string;
  readonly filterLabel: string;
  readonly allTowns: string;
  readonly filterAction: string;
  /** "{from}-{to} of {total}", the digits already in the locale's form. */
  readonly showing: (from: string, to: string, total: string) => string;
  readonly newer: string;
  readonly older: string;
  /** "Page {n} of {pages}". */
  readonly pageOf: (page: string, pages: string) => string;
  readonly pagerLabel: string;
  readonly empty: string;
}

export interface CivicVotesIndexCopy {
  readonly hero: VotesHeroCopy;
  readonly votes: VotesIndexCopy;
  readonly archive: ArchiveIndexCopy;
}

export const CIVIC_VOTES_INDEX_COPY: Record<Locale, CivicVotesIndexCopy> = {
  he: {
    hero: {
      kicker: 'הצבעות פומביות',
      nationwide: 'כל הארץ',
      headingLead: 'מה על הפרק בקהילה',
      headingEm: 'שלכם.',
      deck: 'כל הנושאים הפעילים במקום אחד. תוצאות בזמן אמת, גלויות לכולם.',
      bylineDesk: 'מדור ההצבעות',
      bylineVerified: 'קול אחד לתושב',
      bylineLive: 'תוצאות בזמן אמת',
      editionLabel: 'מהדורה',
      editionAria: 'בחירת מהדורה',
      myMunicipality: 'הרשות שלי',
      scoutLabel: 'סיירו ברשויות',
      scoutPlaceholder: 'הקלידו שם רשות…',
      scoutNoOptions: 'הרשות עוד לא על הלוח',
      deskLink: 'לדסק הרשות',
      filterLabel: 'סינון',
      filterAria: 'סינון הצבעות',
      filterAll: 'הכל',
      filterActive: 'פעילות',
      filterEnded: 'הסתיימו',
      filterPending: 'ממתינות',
    },
    votes: {
      listLabel: 'ההצבעות במהדורה',
      countLabel: 'הצבעות במהדורה ובסינון שבחרתם',
      loading: 'בטעינה',
      notLoaded: 'לא נטען',
      trustKicker: 'איך נספר קול',
      archiveCta: 'לרשומות הסגורות',
      emptyKickerLive: 'המהדורה ריקה כרגע',
      emptyTextLive:
        'כשנושא נפתח במהדורה הזו הוא מודפס כאן עם הספירה שלו. אפשר לבחור מהדורה של רשות אחרת, או לקרוא את הרשומות הסגורות.',
      emptyEnded: 'עוד לא נסגרו הצבעות במהדורה הזו.',
      emptyPending: 'אין הצבעות שממתינות לפתיחה במהדורה הזו.',
    },
    archive: {
      metaTitle: 'הרשומה הסגורה | תראו',
      metaDescription:
        'כל הצבעה שנסגרה, כפי שנסגרה: הוכרעה, בתיקו או ללא מענה. כל רשומה נשארת פתוחה לכולם.',
      kicker: 'רשומות סגורות · כל הארץ',
      headingLead: 'הרשומה',
      headingEm: 'הסגורה.',
      deck: 'כל הצבעה שנסגרה נשארת כאן כפי שנסגרה: הוכרעה, בתיקו, או ללא מענה כשאיש לא ענה עליה. פתוחה לכולם.',
      closedLabel: 'הצבעות נסגרו',
      authoritiesLabel: 'רשויות עם רשומה סגורה',
      recordsTitle: 'כל רשומה סגורה',
      filterLabel: 'רשות',
      allTowns: 'כל הרשויות',
      filterAction: 'הצג',
      showing: (from, to, total) => `${from}–${to} מתוך ${total}`,
      newer: 'חדשות יותר',
      older: 'ישנות יותר',
      pageOf: (page, pages) => `עמוד ${page} מתוך ${pages}`,
      pagerLabel: 'עמודי הרשומה',
      empty: 'לרשות הזאת עוד אין רשומה סגורה.',
    },
  },
  en: {
    hero: {
      kicker: 'Public Votes',
      nationwide: 'Nationwide',
      headingLead: "What's on the agenda in",
      headingEm: 'your community.',
      deck: 'Every active issue in one place. Real-time results, visible to all.',
      bylineDesk: 'The Votes Desk',
      bylineVerified: 'One ballot per resident',
      bylineLive: 'Real-time results',
      editionLabel: 'Edition',
      editionAria: 'Choose an edition',
      myMunicipality: 'My municipality',
      scoutLabel: 'Browse municipalities',
      scoutPlaceholder: 'Type a municipality name…',
      scoutNoOptions: 'That municipality is not on the board yet',
      deskLink: 'To the municipality desk',
      filterLabel: 'Filter',
      filterAria: 'Filter votes',
      filterAll: 'All',
      filterActive: 'Active',
      filterEnded: 'Ended',
      filterPending: 'Pending',
    },
    votes: {
      listLabel: 'The votes in this edition',
      countLabel: 'votes in the edition and filter you chose',
      loading: 'Loading',
      notLoaded: 'Not loaded',
      trustKicker: 'How a vote counts',
      archiveCta: 'Read the closed records',
      emptyKickerLive: 'This edition is empty right now',
      emptyTextLive:
        "When a topic opens in this edition it prints here with its count. Choose another authority's edition, or read the closed records.",
      emptyEnded: 'No votes have closed in this edition yet.',
      emptyPending: 'No votes are waiting to open in this edition.',
    },
    archive: {
      metaTitle: 'The closed record | Taruu',
      metaDescription:
        'Every vote that closed, as it closed: decided, tied, or without an answer. Every record stays open to all.',
      kicker: 'Closed records · Nationwide',
      headingLead: 'The closed',
      headingEm: 'record.',
      deck: 'Every vote that closed stays here as it closed: decided, tied, or without an answer when nobody answered it. Open to all.',
      closedLabel: 'votes closed',
      authoritiesLabel: 'authorities with a closed record',
      recordsTitle: 'Every closed record',
      filterLabel: 'Authority',
      allTowns: 'All authorities',
      filterAction: 'Show',
      showing: (from, to, total) => `${from}–${to} of ${total}`,
      newer: 'Newer',
      older: 'Older',
      pageOf: (page, pages) => `Page ${page} of ${pages}`,
      pagerLabel: 'Pages of the record',
      empty: 'This authority has no closed record yet.',
    },
  },
};
