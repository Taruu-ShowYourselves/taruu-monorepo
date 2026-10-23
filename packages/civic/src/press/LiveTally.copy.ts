/**
 * The live tally's words (docs/LIVE_TALLY.md): the bar, its legend, the
 * viewers, and the vote boxes the opening prints. Counts arrive as `Count`,
 * so every counted word agrees with its number; times arrive formatted.
 */

import type { Locale } from '../i18n/config';
import { agree, type Count } from '../living-consensus/civic-format';

export interface LiveTallyCopy {
  /** Zero answers: the bar prints no split. */
  readonly noVotes: string;
  readonly votes: (count: Count) => string;
  /** Visible pages on the vote now (presence), counted as a live stream counts viewers. */
  readonly viewing: (count: Count) => string;
  readonly reconnecting: string;
  /** The bar for a screen reader: the total, then each option and its share. */
  readonly barAria: (total: string, parts: string) => string;
  readonly part: (label: string, percent: number) => string;
  /** A part with its count, where the bar prints counts. */
  readonly partCounted: (label: string, percent: number, count: Count) => string;
  readonly closes: (left: string) => string;
  readonly closed: string;
  readonly reopenedOn: (date: string) => string;
  /** The opening's booth: the list's name for a screen reader. */
  readonly boothLabel: string;
  /** The demo booth's stamp and note, in the bars' eyeline (`?demo=1`), and its way out. */
  readonly demoStamp: string;
  readonly demoNote: string;
  readonly demoExit: string;
}

export const LIVE_TALLY_COPY: Record<Locale, LiveTallyCopy> = {
  he: {
    noVotes: 'עדיין אין קולות',
    votes: (count) => agree('he', count, { one: 'קול אחד', other: `${count.text} קולות` }),
    viewing: (count) =>
      agree('he', count, { one: 'צופה אחד עכשיו', other: `${count.text} צופים עכשיו` }),
    reconnecting: 'מתחבר מחדש',
    barAria: (total, parts) => `${total}: ${parts}`,
    part: (label, percent) => `${label} ${percent}%`,
    partCounted: (label, percent, count) => `${label} ${percent}% (${count.text})`,
    closes: (left) => `נסגרת ${left}`,
    closed: 'נסגרה',
    reopenedOn: (date) => `נפתחה מחדש ב-${date}`,
    boothLabel: 'הצבעות פתוחות, בזמן אמת',
    demoStamp: 'הדגמה · DEMO',
    demoNote: 'נושאים וקולות שהומצאו להצגה, לא הצבעה אמיתית.',
    demoExit: 'להצבעות האמיתיות',
  },
  en: {
    noVotes: 'No votes yet',
    votes: (count) => agree('en', count, { one: '1 vote', other: `${count.text} votes` }),
    viewing: (count) =>
      agree('en', count, { one: '1 viewing now', other: `${count.text} viewing now` }),
    reconnecting: 'Reconnecting',
    barAria: (total, parts) => `${total}: ${parts}`,
    part: (label, percent) => `${label} ${percent}%`,
    partCounted: (label, percent, count) => `${label} ${percent}% (${count.text})`,
    closes: (left) => `Closes ${left}`,
    closed: 'Closed',
    reopenedOn: (date) => `Reopened ${date}`,
    boothLabel: 'Open votes, live',
    demoStamp: 'DEMO',
    demoNote: 'Topics and votes invented for presentation, not a real ballot.',
    demoExit: 'Show the real votes',
  },
};
