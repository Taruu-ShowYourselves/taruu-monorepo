/**
 * The record's words (docs/SITE_BENTO_LIVE.md §2): how a vote's state on the
 * public record is said, and the desk that leads with the record when
 * nothing is open. A state is said as what it is: a vote nobody answered is
 * "closed without an answer", never "decided", and carries no result.
 */

import type { Locale } from '../i18n/config';
import { agree, type Count } from '../living-consensus/civic-format';
import type { RecordState } from '../living-consensus/closed';
import type { BentoLink } from './Bento.copy';

export interface RecordCopy {
  readonly states: Readonly<Record<RecordState, string>>;
  /** When it closed, given the day on the civic clock. */
  readonly closedOn: (day: string) => string;
  /** When it closes, given the day on the civic clock. */
  readonly closesOn: (day: string) => string;
  readonly ballots: (count: Count) => string;
  /** The comments the discussion a vote came from drew. */
  readonly discussed: (count: Count) => string;
  readonly record: string;
  /** The desk with nothing open. */
  readonly deskKicker: string;
  readonly deskTitle: string;
  readonly deskNote: string;
  readonly deskEmpty: string;
  readonly archive: BentoLink;
  /** The most discussed closures, and what ranks them. */
  readonly discussedKicker: string;
  readonly discussedNote: string;
}

export const RECORD_COPY: Record<Locale, RecordCopy> = {
  he: {
    states: {
      open: 'פתוחה להצבעה',
      counting: 'נסגרה, בספירה',
      decided: 'הוכרעה',
      tied: 'תיקו',
      tallied: 'נסגרה, נספרה',
      unanswered: 'נסגרה ללא מענה',
    },
    closedOn: (day) => `נסגרה ${day}`,
    closesOn: (day) => `נסגרת ${day}`,
    ballots: (count) => agree('he', count, { one: 'קול אחד', other: `${count.text} קולות` }),
    discussed: (count) =>
      agree('he', count, { one: 'תגובה אחת בדיון', other: `${count.text} תגובות בדיון` }),
    record: 'לרשומה',
    deskKicker: 'הרשומה',
    deskTitle: 'אין כרגע הצבעה פתוחה. כך נסגרו האחרונות.',
    deskNote: 'כל הצבעה שנסגרה נשארת ברשומה, גם כשאיש לא ענה עליה.',
    deskEmpty: 'עוד לא נסגרה הצבעה.',
    discussedKicker: 'נסגרו אחרי הדיון הגדול ביותר',
    discussedNote: 'ההצבעות שנסגרו, לפי מספר התגובות בדיון הציבורי שממנו עלו.',
    archive: { label: 'כל הרשומה הסגורה', href: 'votes/archive' },
  },
  en: {
    states: {
      open: 'Open to vote',
      counting: 'Closed, being counted',
      decided: 'Decided',
      tied: 'A tie',
      tallied: 'Closed, counted',
      unanswered: 'Closed without an answer',
    },
    closedOn: (day) => `Closed ${day}`,
    closesOn: (day) => `Closes ${day}`,
    ballots: (count) => agree('en', count, { one: 'one ballot', other: `${count.text} ballots` }),
    discussed: (count) =>
      agree('en', count, { one: 'one comment in its discussion', other: `${count.text} comments in its discussion` }),
    record: 'The record',
    deskKicker: 'The record',
    deskTitle: 'Nothing is open right now. This is how the latest closed.',
    deskNote: 'Every vote that closes stays on the record, even when nobody answered it.',
    deskEmpty: 'No vote has closed yet.',
    discussedKicker: 'Closed after the largest discussion',
    discussedNote: 'The votes that closed, ranked by the comments in the public discussion they came from.',
    archive: { label: 'The whole closed record', href: 'votes/archive' },
  },
};
