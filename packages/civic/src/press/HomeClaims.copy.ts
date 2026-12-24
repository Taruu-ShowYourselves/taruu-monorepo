/**
 * The words of the home's claims (docs/HOME_VOTE_DESK.md "The claims"). Each
 * claim's head and note are `THESIS_BEATS`, its door is `CHAPTER_DOORS`; this
 * module holds what each band says about its own picture: the captions, the
 * legend, the sentences a figure sits in, and the sentence each picture
 * gives a screen reader. Counts agree with their nouns (`agree`).
 */

import type { Locale } from '../i18n/config';
import { agree, type Count } from '../living-consensus/civic-format';

export interface HomeClaimsCopy {
  /** A read that failed, in the place of what it would have drawn. */
  readonly unreadable: string;
  readonly listen: {
    /** Under the count of every topic heard: since when. */
    readonly since: (day: string) => string;
    /** The listening line for a screen reader. */
    readonly lineAria: (total: Count, days: Count, peak: Count) => string;
    /** The newest day's mark under the line. */
    readonly today: string;
    /** Above the categories' strip. */
    readonly about: string;
    /** The categories past the strip's first few, as one segment. */
    readonly rest: (categories: Count) => string;
    /** The towns: how many, and the busiest by name and count. */
    readonly towns: (towns: Count, busiest: string) => string;
    /** One of the busiest, as it sits in that sentence. */
    readonly town: (name: string, count: string) => string;
    readonly nothingHeard: string;
  };
  readonly majority: {
    /** How many are open and where. */
    readonly open: (open: Count, knesset: Count, local: Count) => string;
    /** How many votes they hold. */
    readonly cast: (cast: Count) => string;
    readonly legendOpen: string;
    readonly legendGathering: string;
    readonly legendCarried: (floor: Count) => string;
    /** The field for a screen reader. */
    readonly fieldAria: (open: Count, carried: Count, floor: Count) => string;
    readonly noneOpen: string;
  };
  readonly score: {
    readonly agreed: string;
    readonly matched: string;
    readonly representation: string;
    readonly unmeasured: string;
    /** What the score rests on and how it accrues. */
    readonly explain: string;
    /** The arithmetic for a screen reader. */
    readonly sumAria: (agreed: string, matched: string, score: string) => string;
  };
}

export const HOME_CLAIMS_COPY: Record<Locale, HomeClaimsCopy> = {
  he: {
    unreadable: 'לא הצלחנו לקרוא את הרשומה כרגע.',
    listen: {
      since: (day) => `נושאים שתושבים העלו בקבוצות ציבוריות, מאז ${day}`,
      lineAria: (total, days, peak) =>
        `${total.text} נושאים ב־${days.text} ימים. ${agree('he', peak, {
          one: 'ביום העמוס ביותר נשמע נושא אחד',
          other: `ביום העמוס ביותר נשמעו ${peak.text} נושאים`,
        })}.`,
      today: 'היום',
      about: 'על מה מדברים',
      rest: (categories) =>
        agree('he', categories, { one: 'ועוד נושא אחד', other: `ועוד ${categories.text} נושאים` }),
      towns: (towns, busiest) =>
        `${agree('he', towns, { one: 'נשמע ברשות אחת', other: `נשמע ב־${towns.text} רשויות` })}. הכי הרבה ${busiest}.`,
      town: (name, count) => `ב${name} (${count})`,
      nothingHeard: 'עוד לא נשמע נושא. הנושא הראשון שיעלה בקבוצה ציבורית יופיע כאן.',
    },
    majority: {
      open: (open, knesset, local) =>
        knesset.value === open.value
          ? `${agree('he', open, { one: 'הצבעה אחת פתוחה', other: `${open.text} הצבעות פתוחות` })} עכשיו, ${open.value === 1 ? 'על הצעת חוק' : 'כולן על הצעות חוק'} בכנסת.`
          : local.value === open.value
            ? `${agree('he', open, { one: 'הצבעה אחת פתוחה', other: `${open.text} הצבעות פתוחות` })} עכשיו ברשויות המקומיות.`
            : `${open.text} הצבעות פתוחות עכשיו: ${knesset.text} בכנסת ו־${local.text} ברשויות המקומיות.`,
      cast: (cast) =>
        cast.value === 0
          ? 'עוד לא נספר בהן קול.'
          : agree('he', cast, { one: 'נספר בהן קול אחד.', other: `נספרו בהן ${cast.text} קולות.` }),
      legendOpen: 'פתוחה, עוד בלי קולות',
      legendGathering: 'אוספת קולות',
      legendCarried: (floor) => `${floor.text} קולות ומעלה: הרוב נכנס למנדט`,
      fieldAria: (open, carried, floor) =>
        `${open.text} הצבעות פתוחות. ב־${carried.text} מהן כבר יש ${floor.text} קולות ומעלה.`,
      noneOpen: 'אין כרגע הצבעה פתוחה. כשתיפתח הצבעה היא תופיע כאן.',
    },
    score: {
      agreed: 'פריטים שבהם הכנסת הצביעה כמו הציבור',
      matched: 'פריטים שגם הציבור וגם הכנסת הכריעו',
      representation: 'ציון הייצוג',
      unmeasured: 'טרם נמדד',
      explain: 'הציון הכולל נשען על הייצוג ועל האמון, ונצבר פריט אחר פריט לאורך כל הכהונה.',
      sumAria: (agreed, matched, score) =>
        `${agreed} פריטים שבהם הכנסת הצביעה כמו הציבור, מתוך ${matched} שהכריעו שניהם: ציון הייצוג ${score}.`,
    },
  },
  en: {
    unreadable: 'The record could not be read right now.',
    listen: {
      since: (day) => `topics residents raised in public groups, since ${day}`,
      lineAria: (total, days, peak) =>
        `${total.text} topics over ${days.text} days. ${agree('en', peak, {
          one: 'The busiest day heard one topic',
          other: `The busiest day heard ${peak.text} topics`,
        })}.`,
      today: 'Today',
      about: 'What people raise',
      rest: (categories) =>
        agree('en', categories, { one: 'and one more', other: `and ${categories.text} more` }),
      towns: (towns, busiest) =>
        `${agree('en', towns, { one: 'Heard in one authority', other: `Heard in ${towns.text} authorities` })}. Most of all ${busiest}.`,
      town: (name, count) => `in ${name} (${count})`,
      nothingHeard:
        'Nothing has been heard yet. The first topic raised in a public group will appear here.',
    },
    majority: {
      open: (open, knesset, local) =>
        knesset.value === open.value
          ? `${agree('en', open, { one: 'One ballot is open', other: `${open.text} ballots are open` })} now, ${open.value === 1 ? 'on a bill' : 'all on bills'} in the Knesset.`
          : local.value === open.value
            ? `${agree('en', open, { one: 'One ballot is open', other: `${open.text} ballots are open` })} now in the local authorities.`
            : `${open.text} ballots are open now: ${knesset.text} in the Knesset and ${local.text} in the local authorities.`,
      cast: (cast) =>
        cast.value === 0
          ? 'No vote has been counted on them yet.'
          : agree('en', cast, {
              one: 'One vote has been counted on them.',
              other: `${cast.text} votes have been counted on them.`,
            }),
      legendOpen: 'Open, no votes yet',
      legendGathering: 'Gathering votes',
      legendCarried: (floor) => `${floor.text} votes or more: the majority enters the mandate`,
      fieldAria: (open, carried, floor) =>
        `${open.text} open ballots. ${carried.text} of them already hold ${floor.text} votes or more.`,
      noneOpen: 'No ballot is open right now. The next one to open will appear here.',
    },
    score: {
      agreed: 'items where the Knesset voted as the public did',
      matched: 'items both the public and the Knesset decided',
      representation: 'representation score',
      unmeasured: 'Not measured yet',
      explain:
        'The overall score rests on representation and trust, and accrues item by item across the whole term.',
      sumAria: (agreed, matched, score) =>
        `${agreed} items where the Knesset voted as the public did, of ${matched} both decided: a representation score of ${score}.`,
    },
  },
};
