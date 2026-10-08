/**
 * The Knesset page's words (/knesset, docs/SITE_BENTO.md §5 Civic): the
 * plenum day order as a bento. The desk's own words moved here from the
 * page unchanged; the bento adds the figure labels, the sitting card and
 * the agenda band's head.
 */

import type { Locale } from '../i18n/config';
import type { Count } from '../living-consensus/civic-format';

export interface CivicKnessetCopy {
  readonly kicker: string;
  readonly headlineLead: string;
  readonly headlineAccent: string;
  readonly standfirst: string;
  readonly noticeStamp: string;
  readonly noticeLede: string;
  readonly noticeNote: string;
  readonly foundersCta: string;
  /** Across to the roster: this desk is the agenda, that page is the house. */
  readonly rosterCta: string;
  readonly backLink: string;
  /** The opening's name for assistive tech. */
  readonly openingLabel: string;
  /** Over the count of open national ballots. */
  readonly openTag: string;
  readonly openLabel: string;
  /** The ink card: the newest sitting this edition carries. */
  readonly sittingKicker: string;
  readonly sittingsLabel: string;
  readonly agendaLabel: string;
  readonly agendaKicker: string;
  readonly agendaTitle: string;
  readonly agendaLede: string;
  /** Over the plenum's roll calls when nothing is open: the record's figure. */
  readonly recordTag: string;
  readonly recordLabel: string;
  readonly recordSplit: (passed: Count, rejected: Count) => string;
  /** The agenda band's head when it carries closed sittings. */
  readonly recordTitle: string;
  readonly recordLede: string;
  readonly withheld: string;
}

export const CIVIC_KNESSET_COPY: Record<Locale, CivicKnessetCopy> = {
  he: {
    kicker: 'המהדורה הארצית · THE NATIONAL DESK',
    headlineLead: 'על סדר היום',
    headlineAccent: 'בכנסת.',
    standfirst:
      'סדר יומה של מליאת הכנסת, ישירות מהמקור הרשמי, סעיף אחר סעיף. על כל נושא ' +
      'שעל שולחן המליאה נפתחת כאן הצבעה אזרחית: אותו מנגנון אימות, אותה ספירה ' +
      'שקופה, בקנה מידה ארצי.',
    noticeStamp: 'בהכנה · דפוס',
    noticeLede: 'סדר היום הבא של המליאה יופיע כאן ברגע שיתפרסם.',
    noticeNote:
      'המערכת מושכת את סדר יום המליאה ממאגר המידע הרשמי של הכנסת. בין מושבים, ' +
      'כשאין ישיבה קרובה, הדסק ממתין לסדר היום הבא.',
    foundersCta: 'הצטרפו למייסדים',
    rosterCta: 'מי מצביע שם? למצבת הכנסת',
    backLink: 'לנושאי הרשויות המקומיות',
    openingLabel: 'על סדר היום בכנסת',
    openTag: 'על שולחן המליאה',
    openLabel: 'הצבעות ארציות פתוחות על סדר היום',
    sittingKicker: 'הישיבה החדשה במהדורה',
    sittingsLabel: 'ישיבות מליאה במהדורה',
    agendaLabel: 'סדר יום המליאה',
    agendaKicker: 'סדר יום המליאה',
    agendaTitle: 'כל סעיף בסדר היום הוא הצבעה פתוחה',
    agendaLede: 'הסעיפים בסדר הרשמי של כל ישיבה. כותרת של סעיף פותחת את הפתק שלו.',
    recordTag: 'המליאה הכריעה',
    recordLabel: 'סעיפים שהמליאה הכריעה בהצבעה שמית, בישיבות שבעמוד',
    recordSplit: (passed, rejected) => `${passed.text} התקבלו · ${rejected.text} נדחו`,
    recordTitle: 'מה עלה על שולחן המליאה, ומה הוכרע',
    recordLede:
      'הסעיפים בסדר הרשמי של כל ישיבה. ליד כל סעיף: מה ענה הציבור כאן, ' +
      'ומה הכריעה המליאה בהצבעה השמית.',
    withheld: 'אין נתון',
  },
  en: {
    kicker: 'THE NATIONAL EDITION · THE NATIONAL DESK',
    headlineLead: 'On the agenda',
    headlineAccent: 'in the Knesset.',
    standfirst:
      'The Knesset plenum agenda, straight from the official source, item by ' +
      'item. Every topic on the plenum table opens a civic vote here: the same ' +
      'verification mechanism, the same transparent count, at national scale.',
    noticeStamp: 'IN PREPARATION · PRESS',
    noticeLede: 'The next plenum agenda appears here the moment it is published.',
    noticeNote:
      "The system pulls the plenum agenda from the Knesset's official data " +
      'store. Between sessions, with no sitting close at hand, the desk waits ' +
      'for the next agenda.',
    foundersCta: 'Join the founders',
    rosterCta: 'Who votes there? To the roster',
    backLink: 'To the municipal topics',
    openingLabel: 'On the agenda in the Knesset',
    openTag: 'On the plenum table',
    openLabel: 'National ballots open on the agenda',
    sittingKicker: 'Newest sitting in this edition',
    sittingsLabel: 'Plenum sittings in this edition',
    agendaLabel: 'The plenum day order',
    agendaKicker: 'The plenum day order',
    agendaTitle: 'Every item on the day order is an open ballot',
    agendaLede: "Items run in each sitting's official order. An item's title opens its ballot.",
    recordTag: 'The plenum decided',
    recordLabel: 'Items the plenum decided by roll call, in the sittings on this page',
    recordSplit: (passed, rejected) => `${passed.text} passed · ${rejected.text} rejected`,
    recordTitle: 'What came before the plenum, and what it decided',
    recordLede:
      "Items run in each sitting's official order. Beside each: what the public " +
      'answered here, and what the plenum decided in its roll call.',
    withheld: 'No figure',
  },
};
