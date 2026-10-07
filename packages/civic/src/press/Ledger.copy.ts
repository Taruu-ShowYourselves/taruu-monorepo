/**
 * The live ledger's words (docs/SITE_BENTO_LIVE.md §1, §4): the home's
 * opening as the mechanism working. The brand line is the legacy thesis
 * (`INTRO_COPY.thesisAskQuote`); this module carries the standfirst, the
 * actions, and the labels every figure, mark and dispatch item prints
 * under. No string here carries a figure: every number comes from the
 * ledger's read and is set beside its label.
 */

import type { Locale } from '../i18n/config';
import { agree, type Count } from '../living-consensus/civic-format';
import type { MarkState } from './map-marks';
import type { BentoLink } from './Bento.copy';

/** The readout's figures, in the order they print. */
export const READOUT_KEYS = ['heardWeek', 'townsWeek', 'votesClosed', 'sourcesWatched'] as const;
export type ReadoutKey = (typeof READOUT_KEYS)[number];

export interface LedgerCopy {
  /** One sentence naming the mechanism; no figure. */
  readonly standfirst: string;
  readonly findTown: BentoLink;
  readonly howItWorks: BentoLink;
  readonly readoutLabel: string;
  readonly readout: Readonly<Record<ReadoutKey, string>>;
  readonly mapKicker: string;
  readonly mapAlt: string;
  /** The legend's word for each state, and the towns that show it. */
  readonly states: Readonly<Record<MarkState, string>>;
  readonly towns: (count: Count) => string;
  /** When this reading was taken, given the hour on the civic clock. */
  readonly updated: (time: string) => string;
  readonly dispatchKicker: string;
  /** What a heard topic is, said once above the dispatch. */
  readonly dispatchNote: string;
  readonly discussions: (count: Count) => string;
  readonly dispatchEmpty: string;
  /** How many votes have closed, before the link to the record. */
  readonly closed: (count: Count) => string;
  readonly record: BentoLink;
  readonly mapEmpty: string;
}

export const LEDGER_COPY: Record<Locale, LedgerCopy> = {
  he: {
    standfirst:
      'נושא עולה בעיר, נפתח להצבעה, התושבים מכריעים, והרוב מוגש לרשות. כאן רואים את זה קורה, מהרשומה עצמה.',
    findTown: { label: 'מצאו את הלוח של העיר שלכם', href: 'explore' },
    howItWorks: { label: 'איך נושא הופך להצבעה', href: 'how-it-works' },
    readoutLabel: 'הרשומה, עכשיו',
    readout: {
      heardWeek: 'נושאים נשמעו השבוע',
      townsWeek: 'ערים נשמעו השבוע',
      votesClosed: 'הצבעות נסגרו',
      sourcesWatched: 'קבוצות ציבוריות במעקב',
    },
    mapKicker: 'המפה, מהרשומה',
    mapAlt: 'מפת ישראל: ערים שנשמעו בהן נושאים, ערים שנסגרו בהן הצבעות, וערים עם הצבעה פתוחה',
    states: { heard: 'נשמע', closed: 'נסגר', open: 'פתוח להצבעה' },
    towns: (count) => agree('he', count, { one: 'עיר אחת', other: `${count.text} ערים` }),
    updated: (time) => `עודכן ${time}`,
    dispatchKicker: 'נשמע עכשיו',
    dispatchNote: 'נושאים שתושבים העלו בקבוצות ציבוריות. עוד לא הצבעה.',
    discussions: (count) => agree('he', count, { one: 'דיון אחד', other: `${count.text} דיונים` }),
    dispatchEmpty: 'עוד לא נשמע נושא.',
    closed: (count) =>
      agree('he', count, { one: 'הצבעה אחת נסגרה', other: `${count.text} הצבעות נסגרו` }),
    record: { label: 'לרשומה הסגורה', href: 'votes/archive' },
    mapEmpty: 'אין עדיין עיר על המפה.',
  },
  en: {
    standfirst:
      'A topic is raised in a town, opens as a vote, residents decide it, and the majority goes to the authority. Here you watch it happen, from the record itself.',
    findTown: { label: "Find your town's table", href: 'explore' },
    howItWorks: { label: 'How a topic becomes a vote', href: 'how-it-works' },
    readoutLabel: 'The record, now',
    readout: {
      heardWeek: 'topics heard this week',
      townsWeek: 'towns heard from this week',
      votesClosed: 'votes closed',
      sourcesWatched: 'public groups watched',
    },
    mapKicker: 'The map, from the record',
    mapAlt: 'Map of Israel: towns where topics were heard, towns where votes closed, and towns with an open vote',
    states: { heard: 'heard', closed: 'closed', open: 'open to vote' },
    towns: (count) => agree('en', count, { one: 'one town', other: `${count.text} towns` }),
    updated: (time) => `Updated ${time}`,
    dispatchKicker: 'Heard now',
    dispatchNote: 'Topics residents raised in public groups. Not a vote yet.',
    discussions: (count) =>
      agree('en', count, { one: 'one discussion', other: `${count.text} discussions` }),
    dispatchEmpty: 'No topic has been heard yet.',
    closed: (count) => agree('en', count, { one: 'one vote closed', other: `${count.text} votes closed` }),
    record: { label: 'The closed record', href: 'votes/archive' },
    mapEmpty: 'No town is on the map yet.',
  },
};
