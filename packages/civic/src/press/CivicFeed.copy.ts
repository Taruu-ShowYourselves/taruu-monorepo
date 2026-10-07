/**
 * The feed's words (docs/SITE_BENTO.md §5, §6): the reader's own deck and the
 * rail the bento sets beside it. The reader's lines are the ones it has always
 * printed; the rail adds only what the composition around the deck needs.
 */

import type { Locale } from '../i18n/config';

/** What the reader prints in its bar, its empty edition and its no-match card. */
export interface FeedReaderCopy {
  /** The page's one heading, in the reader's bar. */
  readonly title: string;
  readonly progressLabel: string;
  readonly emptyKicker: string;
  readonly emptyTitle: string;
  readonly emptyTitleRed: string;
  readonly emptyText: string;
  readonly emptyCta: string;
  readonly noMatchTitle: string;
  readonly noMatchText: string;
  readonly noMatchCta: string;
  readonly allVotes: string;
}

/** The rail beside the deck: the run's count, and how the deck reads. */
export interface FeedRailCopy {
  readonly countKicker: string;
  /** Read after the run's figure: what it counts. */
  readonly countLabel: string;
  readonly knesset: string;
  readonly local: string;
  readonly howKicker: string;
  readonly howTitle: string;
  readonly howText: string;
}

export interface CivicFeedCopy {
  readonly reader: FeedReaderCopy;
  readonly rail: FeedRailCopy;
}

export const CIVIC_FEED_COPY: Record<Locale, CivicFeedCopy> = {
  he: {
    reader: {
      title: 'המהדורה שלי',
      progressLabel: 'התקדמות במהדורה',
      emptyKicker: 'המהדורה שלי · MY EDITION',
      emptyTitle: 'אין נושאים פתוחים',
      emptyTitleRed: 'כרגע.',
      emptyText:
        'ברגע שייפתח נושא ברשות שלכם או על שולחן הכנסת, הוא יופיע כאן ראשון. בינתיים אפשר לעלות נושא משלכם.',
      emptyCta: 'העלו נושא',
      noMatchTitle: 'אין נושא פתוח שעונה לחיפוש.',
      noMatchText:
        'נסו מילה אחרת, או פתחו את המהדורה חזרה לכל הארץ. אם הנושא שחיפשתם לא על השולחן - אפשר להעלות אותו.',
      noMatchCta: 'חזרה למהדורה המלאה',
      allVotes: 'לכל ההצבעות',
    },
    rail: {
      countKicker: 'על השולחן',
      countLabel: 'נושאים פתוחים במהדורה הזו',
      knesset: 'בכנסת',
      local: 'ברשויות',
      howKicker: 'איך קוראים',
      howTitle: 'נושא אחד בכל מסך',
      howText:
        'גוללים לנושא הבא. לחיצה על כרטיס מעבירה בין הכותרת, הרקע של הנושא והפתק. הנושאים של הרשות שלכם מגיעים ראשונים, והחיפוש מצמצם את המהדורה לפי מילה או לפי רשות.',
    },
  },
  en: {
    reader: {
      title: 'My edition',
      progressLabel: 'Progress through the edition',
      emptyKicker: 'MY EDITION · THE FEED',
      emptyTitle: 'No topics are open',
      emptyTitleRed: 'right now.',
      emptyText:
        "The moment a topic opens in your municipality or on the Knesset's table, it will appear here first. In the meantime, you can raise one of your own.",
      emptyCta: 'Raise a topic',
      noMatchTitle: 'No open topic answers that search.',
      noMatchText:
        'Try another word, or open the edition back up to the whole country. If the topic you looked for is not on the table, you can put it there.',
      noMatchCta: 'Back to the full edition',
      allVotes: 'All votes',
    },
    rail: {
      countKicker: 'On the table',
      countLabel: 'open topics in this edition',
      knesset: 'at the Knesset',
      local: 'in the authorities',
      howKicker: 'How to read it',
      howTitle: 'One topic to a screen',
      howText:
        "Scroll for the next topic. Tapping a card pages it between the headline, the topic's background and the ballot. Your own authority's topics come first, and search narrows the edition by a word or by an authority.",
    },
  },
};
