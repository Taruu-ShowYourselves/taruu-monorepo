/**
 * The desk's focus stage (docs/HOME_VOTE_DESK.md "The focus stage"): the
 * words it prints around the ballot in focus. The record's background labels
 * (the Knesset, the session, the official document) are the vote page's own,
 * `VOTE_DETAIL_COPY`; the place's stages and the voters' count are the desk's,
 * `VOTE_DESK_COPY`. Dates arrive formatted, counts as `Count`.
 */
import type { Locale } from '../i18n/config';
import { agree, type Count } from '../living-consensus/civic-format';

export interface FocusStageCopy {
  /** The stage's name for assistive technology. */
  readonly label: string;
  readonly aboutKicker: string;
  readonly countKicker: string;
  /** Each option's answers, beside its share, once the visitor has answered. */
  readonly answers: (count: Count) => string;
  /** Where the split stands until the visitor answers. */
  readonly splitVeiled: string;
  readonly datesKicker: string;
  readonly opened: string;
  readonly reopened: string;
  /** The close's day, the time left beside it. */
  readonly closes: string;
  /** The way on to the vote's own page, for a ballot on the record. */
  readonly onward: string;
  /** In the onward link's place on the demo, whose ballots have no page. */
  readonly demoNote: string;
}

export const FOCUS_STAGE_COPY: Record<Locale, FocusStageCopy> = {
  he: {
    label: 'ההצבעה במבט קרוב',
    aboutKicker: 'על מה מצביעים',
    countKicker: 'הספירה',
    answers: (count) => `${count.text} ${agree('he', count, { one: 'קול', other: 'קולות' })}`,
    splitVeiled: 'החלוקה בין התשובות נפתחת אחרי שמצביעים.',
    datesKicker: 'לוח הזמנים',
    opened: 'נפתחה',
    reopened: 'נפתחה מחדש',
    closes: 'נסגרת',
    onward: 'לעמוד ההצבעה המלא ←',
    demoNote: 'זו הדגמה: השאלה והמספרים מומצאים, ואין לה עמוד משלה.',
  },
  en: {
    label: 'The vote, up close',
    aboutKicker: 'What is being decided',
    countKicker: 'The count',
    answers: (count) => `${count.text} ${agree('en', count, { one: 'vote', other: 'votes' })}`,
    splitVeiled: 'The split between the answers opens once you answer.',
    datesKicker: 'Timeline',
    opened: 'Opened',
    reopened: 'Reopened',
    closes: 'Closes',
    onward: "The vote's full page →",
    demoNote:
      'A demonstration: the question and its figures are invented, and it has no page of its own.',
  },
};
