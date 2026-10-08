/**
 * The words of a heard topic (docs/SITE_BENTO_LIVE.md §2): a topic residents
 * raised in public groups, summarised by machine, and not a vote. It is said
 * as heard, never as open, and it carries no tally and no result.
 */

import type { Locale } from '../i18n/config';
import { agree, type Count } from '../living-consensus/civic-format';

export interface HeardCopy {
  /** The stamp on a heard topic. */
  readonly stamp: string;
  /** The comments and reactions a topic's own discussion drew. */
  readonly comments: (count: Count) => string;
  readonly reactions: (count: Count) => string;
  /** The desk of heard topics: nationwide when `town` is null. */
  readonly deskKicker: string;
  readonly deskTitle: (town: string | null) => string;
  /** What a heard topic is, and what it is not, said once above the desk. */
  readonly deskNote: string;
  /** How many topics the read holds for the desk's scope. */
  readonly deskCount: (count: Count, town: string | null) => string;
  readonly deskEmpty: (town: string | null) => string;
}

export const HEARD_COPY: Record<Locale, HeardCopy> = {
  he: {
    stamp: 'נשמע',
    comments: (count) => agree('he', count, { one: 'תגובה אחת', other: `${count.text} תגובות` }),
    reactions: (count) =>
      agree('he', count, { one: 'סימון רגש אחד', other: `${count.text} סימוני רגש` }),
    deskKicker: 'נשמע בקבוצות',
    deskTitle: (town) => (town ? `מה נשמע ב${town}` : 'מה נשמע בערים'),
    deskNote:
      'נושאים שתושבים העלו בקבוצות ציבוריות, בסיכום אוטומטי של הדיון. זו עוד לא הצבעה, ואין כאן ספירה.',
    deskCount: (count, town) =>
      agree('he', count, {
        one: town ? `נושא אחד נשמע ב${town}` : 'נושא אחד נשמע',
        other: town ? `${count.text} נושאים נשמעו ב${town}` : `${count.text} נושאים נשמעו`,
      }),
    deskEmpty: (town) => (town ? `עוד לא נשמע נושא ב${town}.` : 'עוד לא נשמע נושא.'),
  },
  en: {
    stamp: 'Heard',
    comments: (count) => agree('en', count, { one: 'one comment', other: `${count.text} comments` }),
    reactions: (count) => agree('en', count, { one: 'one reaction', other: `${count.text} reactions` }),
    deskKicker: 'Heard in the groups',
    deskTitle: (town) => (town ? `What is heard in ${town}` : 'What is heard in the towns'),
    deskNote:
      'Topics residents raised in public groups, summarised automatically from the discussion. Not a vote yet, and nothing here is a count.',
    deskCount: (count, town) =>
      agree('en', count, {
        one: town ? `one topic heard in ${town}` : 'one topic heard',
        other: town ? `${count.text} topics heard in ${town}` : `${count.text} topics heard`,
      }),
    deskEmpty: (town) => (town ? `No topic has been heard in ${town} yet.` : 'No topic has been heard yet.'),
  },
};
