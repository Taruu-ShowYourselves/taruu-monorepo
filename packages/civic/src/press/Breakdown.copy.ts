/**
 * The breakdown's words (docs/LIVE_TALLY.md §4): the panel, each dimension
 * and its values, a withheld row, and what the panel does not print. The
 * values are the published surveys' (IDI); the age bands are worded from
 * the band table, never typed here a second time.
 */

import type { Locale } from '../i18n/config';
import {
  AGE_BANDS,
  type AgeBand,
  type DeclaredDimension,
  type DimensionId,
  type DimensionValue,
} from '../living-consensus/breakdown';
import { agree, type Count } from '../living-consensus/civic-format';

type DeclaredId = DeclaredDimension['id'];

export interface BreakdownCopy {
  readonly kicker: string;
  readonly title: string;
  /** The dimension switch, for a screen reader. */
  readonly dimensionsLabel: string;
  readonly dimensions: Readonly<Record<DimensionId, string>>;
  readonly values: { readonly [D in DeclaredId]: Readonly<Record<DimensionValue<D>, string>> };
  readonly ageBand: (band: AgeBand) => string;
  /** A row whose split is withheld: no count prints with it. */
  readonly withheld: string;
  readonly rowTotal: (count: Count) => string;
  /** The answers a table does not print, as one count with no option. */
  readonly unprinted: (count: Count) => string;
  /** How a group prints, from the database's floor. */
  readonly floorNote: (floor: Count) => string;
  /** No group in the vote prints yet. */
  readonly empty: (floor: Count) => string;
  /** Where the values come from. */
  readonly source: string;
  /** The tiles beside the table: how a group prints, and where the values come from. */
  readonly floorKicker: string;
  readonly sourceKicker: string;
  /** The way to the questions, printed once consent can be given. */
  readonly answerCta: string;
  /** Printed where the breakdown could not be read: a failed read, never an empty breakdown. */
  readonly unreadable: string;
}

export const BREAKDOWN_COPY: Record<Locale, BreakdownCopy> = {
  he: {
    kicker: 'פילוח',
    title: 'התשובות לפי קבוצות',
    dimensionsLabel: 'פילוח לפי',
    dimensions: {
      gender: 'מגדר',
      community: 'לאום',
      camp: 'מחנה פוליטי',
      religiosity: 'דתיות',
      age: 'גיל',
    },
    values: {
      gender: { woman: 'נשים', man: 'גברים' },
      community: { jewish: 'יהודים', arab: 'ערבים', druze: 'דרוזים', other: 'אחרים' },
      camp: { right: 'ימין', centre: 'מרכז', left: 'שמאל' },
      religiosity: {
        haredi: 'חרדים',
        religious: 'דתיים',
        traditional: 'מסורתיים',
        secular: 'חילונים',
      },
    },
    ageBand: (band) => (band.to === null ? `${band.from} ומעלה` : `${band.from} עד ${band.to}`),
    withheld: 'עדיין מעט מדי תשובות',
    rowTotal: (count) => agree('he', count, { one: 'תשובה אחת', other: `${count.text} תשובות` }),
    unprinted: (count) =>
      agree('he', count, {
        one: 'תשובה אחת לא מודפסת כאן: בלי הצהרה, ממתינה, או בקבוצה קטנה מדי',
        other: `${count.text} תשובות לא מודפסות כאן: בלי הצהרה, ממתינות, או בקבוצה קטנה מדי`,
      }),
    floorNote: (floor) =>
      `כל קבוצה מודפסת מ-${floor.text} תשובות ומעלה ומתעדכנת במנות, כך שאף תשובה בודדת לא מזיזה שורה מודפסת.`,
    empty: (floor) =>
      `כל קבוצה מודפסת מ-${floor.text} תשובות ומעלה. אף קבוצה בהצבעה הזו עוד לא הגיעה לשם.`,
    source: 'מגדר, לאום, מחנה ודתיות כפי שהמצביעים הצהירו בהסכמה; גיל לפי תעודה מאומתת.',
    floorKicker: 'איך קבוצה מודפסת',
    sourceKicker: 'מאיפה הנתונים',
    answerCta: 'לענות על השאלות לפילוח',
    unreadable: 'לא הצלחנו לקרוא את הפילוח כרגע.',
  },
  en: {
    kicker: 'Breakdown',
    title: 'Answers by group',
    dimensionsLabel: 'Break down by',
    dimensions: {
      gender: 'Gender',
      community: 'Community',
      camp: 'Political camp',
      religiosity: 'Religiosity',
      age: 'Age',
    },
    values: {
      gender: { woman: 'Women', man: 'Men' },
      community: { jewish: 'Jewish', arab: 'Arab', druze: 'Druze', other: 'Other' },
      camp: { right: 'Right', centre: 'Centre', left: 'Left' },
      religiosity: {
        haredi: 'Haredi',
        religious: 'Religious',
        traditional: 'Traditional',
        secular: 'Secular',
      },
    },
    ageBand: (band) => (band.to === null ? `${band.from} and over` : `${band.from} to ${band.to}`),
    withheld: 'Too few answers yet',
    rowTotal: (count) => agree('en', count, { one: '1 answer', other: `${count.text} answers` }),
    unprinted: (count) =>
      agree('en', count, {
        one: '1 answer not printed here: undeclared, pending, or in a group too small to print',
        other: `${count.text} answers not printed here: undeclared, pending, or in a group too small to print`,
      }),
    floorNote: (floor) =>
      `Each group prints from ${floor.text} answers and updates in batches, so no single answer moves a printed row.`,
    empty: (floor) =>
      `Each group prints from ${floor.text} answers. No group in this vote has reached that yet.`,
    source:
      'Gender, community, camp and religiosity as voters declared them with consent; age from a verified ID.',
    floorKicker: 'How a group prints',
    sourceKicker: 'Where it comes from',
    answerCta: 'Answer the breakdown questions',
    unreadable: 'The breakdown could not be read right now.',
  },
};

/** A value's words: a declared value from the table of words, an age band from its band. */
export function valueLabel(copy: BreakdownCopy, dimension: DimensionId, value: string): string {
  if (dimension === 'age') {
    const band = AGE_BANDS.find((each) => each.value === value);
    return band ? copy.ageBand(band) : value;
  }
  const words: Readonly<Record<string, string>> = copy.values[dimension];
  return words[value] ?? value;
}
