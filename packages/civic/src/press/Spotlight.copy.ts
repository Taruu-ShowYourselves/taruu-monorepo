/**
 * The spotlight's words (docs/HOME_SPOTLIGHT.md): its head, the carousel's
 * names for a screen reader, the controls that move the spotlight, a card's
 * lead figure and its one action, the empty states, and the record's clock
 * in the meta line. Counts arrive as `Count`, so every counted word agrees
 * with its number; times arrive formatted. What other modules already say
 * stays there: the bar's and the demo's words (`LIVE_TALLY_COPY`), the cuts'
 * (`BREAKDOWN_COPY`), the closed record's link (`LEDGER_COPY`).
 */

import type { Locale } from '../i18n/config';
import { agree, type Count } from '../living-consensus/civic-format';

export interface SpotlightCopy {
  /** The page's head: the open votes, counted, none said in words; uncounted while the record cannot vouch for a count. */
  readonly heading: (open: Count | null) => string;
  /** The live dot's words for a screen reader, while the stream is connected. */
  readonly live: string;
  /** The carousel's and a card's role, in the edition's words (`aria-roledescription`). */
  readonly carousel: string;
  readonly slide: string;
  /** One card's place in the set: its group's name, and what a move announces before the title. */
  readonly position: (ordinal: Count, count: Count) => string;
  readonly previous: string;
  readonly next: string;
  /** A cascade card's press: bring this vote to the spotlight. */
  readonly bring: (title: string) => string;
  /** The lead figure's caption: what the answer count counts. */
  readonly answers: (count: Count) => string;
  /** The one action: answer this vote, on its page. */
  readonly act: string;
  /** The same action while no one has answered. */
  readonly actFirst: string;
  /** No ballots yet: the empty state's heading line, and what will print. */
  readonly emptyTitle: string;
  readonly emptyBody: string;
  /** The cuts' sentence, only once the floor has been read from the database. */
  readonly emptyCuts: (floor: Count, dimensions: string) => string;
  /** When the window opened, as the meta line says it ("3 hours ago"). */
  readonly opened: (ago: string) => string;
  /** No open vote to print. */
  readonly noneTitle: string;
  readonly noneBody: string;
  /** The open votes could not be read: a failed read, never an empty set. */
  readonly unreadableTitle: string;
  readonly unreadableBody: string;
}

export const SPOTLIGHT_COPY: Record<Locale, SpotlightCopy> = {
  he: {
    heading: (open) => {
      if (open === null) return 'ההצבעות הפתוחות עכשיו';
      if (open.value === 0) return 'אין כרגע הצבעה פתוחה';
      return agree('he', open, {
        one: 'הצבעה אחת פתוחה עכשיו',
        other: `${open.text} הצבעות פתוחות עכשיו`,
      });
    },
    live: 'מתעדכן בזמן אמת',
    carousel: 'קרוסלה',
    slide: 'הצבעה',
    position: (ordinal, count) => `${ordinal.text} מתוך ${count.text}`,
    previous: 'להצבעה הקודמת',
    next: 'להצבעה הבאה',
    bring: (title) => `להציג במרכז: ${title}`,
    answers: (count) => agree('he', count, { one: 'עונה', other: 'עונים' }),
    act: 'להצביע',
    actFirst: 'להצביע ראשונים',
    emptyTitle: 'עוד אין קולות בהצבעה הזו',
    emptyBody: 'כשתושבים יענו, כאן יודפס הפיצול בין התשובות.',
    emptyCuts: (floor, dimensions) =>
      `מ-${floor.text} עונים בקבוצה יודפס גם הפילוח לפי ${dimensions}.`,
    opened: (ago) => `נפתחה ${ago}`,
    noneTitle: 'אין כרגע הצבעה פתוחה',
    noneBody: 'הצבעה חדשה תעלה כאן ברגע שתיפתח. עד אז, כל מה שנסגר נמצא ברשומה.',
    unreadableTitle: 'לא הצלחנו לקרוא את ההצבעות הפתוחות',
    unreadableBody: 'ההצבעות עצמן לא נפגעו. נסו לרענן את הדף בעוד רגע.',
  },
  en: {
    heading: (open) => {
      if (open === null) return 'The votes open now';
      if (open.value === 0) return 'No vote is open right now';
      return agree('en', open, { one: 'One vote open now', other: `${open.text} votes open now` });
    },
    live: 'Updating live',
    carousel: 'carousel',
    slide: 'vote',
    position: (ordinal, count) => `${ordinal.text} of ${count.text}`,
    previous: 'Previous vote',
    next: 'Next vote',
    bring: (title) => `Bring to the centre: ${title}`,
    answers: (count) => agree('en', count, { one: 'answer', other: 'answers' }),
    act: 'Vote',
    actFirst: 'Be the first to vote',
    emptyTitle: 'No answers on this vote yet',
    emptyBody: 'When residents answer, the split between the answers prints here.',
    emptyCuts: (floor, dimensions) =>
      `From ${floor.text} answers in a group, the breakdown by ${dimensions} prints too.`,
    opened: (ago) => `opened ${ago}`,
    noneTitle: 'No vote is open right now',
    noneBody:
      'A new vote rises here the moment it opens. Until then, everything closed is in the record.',
    unreadableTitle: 'The open votes could not be read',
    unreadableBody: 'The votes themselves are untouched. Try reloading the page in a moment.',
  },
};
