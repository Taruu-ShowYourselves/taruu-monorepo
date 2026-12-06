/**
 * The national status board's words (docs/HOME_SHEETS.md §3.6). No string
 * here carries a figure of its own: every number is a read, set beside its
 * label or passed in as a `Count`. What another surface already says (the
 * states' names, the readout's labels, the live clock, the headline of the
 * house's record) is said in that surface's words, so the board never
 * names a thing a second way. Pure: no React.
 */

import type { Locale } from '../i18n/config';
import { agree, type Count } from '../living-consensus/civic-format';

export interface NationalBoardCopy {
  /** The section's accessible name. */
  readonly sectionLabel: string;
  readonly national: {
    readonly kicker: string;
    /** What the band reads, and how often the live record is read. */
    readonly standfirst: (seconds: Count) => string;
    /** The Knesset rail's kicker: how many of the house's votes have closed. */
    readonly closures: (count: Count) => string;
    readonly closuresLabel: string;
    readonly open: string;
    readonly closed: string;
    readonly items: string;
  };
  readonly municipal: {
    readonly kicker: string;
    /** The head: the week's topics, then the towns they came from; its figures print in the figure role. */
    readonly headline: (towns: Count, topics: Count) => string;
    readonly standfirst: (days: Count) => string;
    readonly dispatchLabel: string;
    readonly open: string;
    readonly closed: string;
    readonly heardAll: string;
  };
  /**
   * The edition the figures not marked live belong to: the page as it was
   * printed, at the hour it was, never a claim that they are current.
   */
  readonly edition: (time: string) => string;
  /** Said beside a figure that moves with each reading of the ledger. */
  readonly liveFigure: string;
  readonly towns: {
    readonly orderLabel: string;
    readonly railLabel: string;
    /** The rail's count: its towns, and the window their heard and closed cover. */
    readonly count: (towns: Count, days: Count) => string;
    readonly previous: string;
    readonly next: string;
    readonly score: string;
    /** Said once in the rail's tile when the scores could not be read; the cards then print none. */
    readonly scoresUnread: string;
    readonly empty: string;
  };
}

export const NATIONAL_BOARD_COPY: Record<Locale, NationalBoardCopy> = {
  he: {
    sectionLabel: 'לוח מצב ארצי',
    national: {
      kicker: 'לוח מצב ארצי · הכנסת',
      standfirst: (seconds) =>
        `הכנסת כפי שהרשומה מראה אותה: מה פתוח להצבעה, מה נסגר, ואילו פריטים מסדר היום הותאמו להצבעה של הציבור. הרשומה החיה נקראת ${agree('he', seconds, { one: 'כל שנייה', other: `כל ${seconds.text} שניות` })}.`,
      closures: (count) =>
        agree('he', count, {
          one: 'הצבעה אחת של הכנסת נסגרה',
          other: `${count.text} הצבעות של הכנסת נסגרו`,
        }),
      closuresLabel: 'ההצבעות האחרונות שנסגרו בכנסת',
      open: 'הצבעות כנסת פתוחות',
      closed: 'הצבעות כנסת נסגרו',
      items: 'פריטי כנסת במעקב',
    },
    municipal: {
      kicker: 'לוח מצב ארצי · הרשויות המקומיות',
      headline: (towns, topics) => {
        if (topics.value === 0) return 'השבוע עוד לא נשמע נושא.';
        const heard = agree('he', topics, { one: 'נושא אחד', other: `${topics.text} נושאים` });
        const from = agree('he', towns, { one: 'מעיר אחת', other: `מ־${towns.text} ערים` });
        return agree('he', topics, {
          one: `השבוע נשמע *${heard}* ${from}.`,
          other: `השבוע נשמעו *${heard}* ${from}.`,
        });
      },
      standfirst: (days) =>
        `מה עולה ברשויות המקומיות, מתוך הקבוצות הציבוריות שבמעקב: בכל עיר, מה נשמע ומה נסגר ב־${days.text} הימים האחרונים, ומה פתוח בה עכשיו.`,
      dispatchLabel: 'הנושאים האחרונים שנשמעו',
      open: 'הצבעות ברשויות פתוחות',
      closed: 'הצבעות ברשויות נסגרו',
      heardAll: 'נושאים נשמעו בסך הכול',
    },
    edition: (time) => `שאר המספרים: מהדורת ${time}`,
    liveFigure: 'מתעדכן חי',
    towns: {
      orderLabel: 'סדר את הערים לפי',
      railLabel: 'כל הערים ברשומה',
      count: (towns, days) =>
        `${agree('he', towns, { one: 'עיר אחת', other: `${towns.text} ערים` })} · ${days.text} ימים`,
      previous: 'העיר הקודמת',
      next: 'העיר הבאה',
      score: 'ציון',
      scoresUnread: 'לא הצלחנו לקרוא את הציונים כרגע.',
      empty: 'אין עדיין עיר ברשומה.',
    },
  },
  en: {
    sectionLabel: 'National status board',
    national: {
      kicker: 'National status board · the Knesset',
      standfirst: (seconds) =>
        `The Knesset as the record shows it: what is open to vote, what closed, and which agenda items were matched to a public vote. The live record is read ${agree('en', seconds, { one: 'every second', other: `every ${seconds.text} seconds` })}.`,
      closures: (count) =>
        agree('en', count, {
          one: 'one Knesset vote closed',
          other: `${count.text} Knesset votes closed`,
        }),
      closuresLabel: 'The latest Knesset votes to close',
      open: 'Knesset votes open',
      closed: 'Knesset votes closed',
      items: 'Knesset items followed',
    },
    municipal: {
      kicker: 'National status board · local authorities',
      headline: (towns, topics) => {
        if (topics.value === 0) return 'No topic has been heard this week.';
        const from = agree('en', towns, { one: 'one town', other: `${towns.text} towns` });
        return agree('en', topics, {
          one: `This week *one topic* was heard, from ${from}.`,
          other: `This week *${topics.text} topics* were heard, from ${from}.`,
        });
      },
      standfirst: (days) =>
        `What the local authorities are raising, from the public groups watched: in each town, what was heard and what closed in the last ${days.text} days, and what is open there now.`,
      dispatchLabel: 'The newest topics heard',
      open: 'council votes open',
      closed: 'council votes closed',
      heardAll: 'topics heard in all',
    },
    edition: (time) => `Other figures: the ${time} edition`,
    liveFigure: 'updates live',
    towns: {
      orderLabel: 'Order the towns by',
      railLabel: 'Every town on the record',
      count: (towns, days) =>
        `${agree('en', towns, { one: 'one town', other: `${towns.text} towns` })} · ${days.text} days`,
      previous: 'Previous town',
      next: 'Next town',
      score: 'Score',
      scoresUnread: 'The scores could not be read right now.',
      empty: 'No town is on the record yet.',
    },
  },
};
