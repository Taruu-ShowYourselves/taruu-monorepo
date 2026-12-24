/**
 * The words of the home's listening section (docs/HOME_CANVAS_BUILD.md §4.3; canvas boards
 * `Listen-D` → `Listen-B`): its headline and count, the switch between the phrases and the town
 * map, the panel of the selection beside them, the scroll cue and the door to the reader's desk.
 * Counts agree with their nouns (`agree`). A sentence that sets some of its words in bold returns
 * runs (`em`), so the renderer never parses markup out of copy.
 */

import type { Locale } from '../i18n/config';
import { agree, type Count } from '../living-consensus/civic-format';

/** The section's two views: the categories as phrases, and the towns as a bubble map. */
export type ListenView = 'phrases' | 'map';

/** A run of a sentence: its words, and whether they carry the sentence's weight. */
export interface ListenRun {
  readonly text: string;
  readonly strong: boolean;
}

/** A sentence whose interpolated parts are strong: em`${count} topics about ${name}.` */
const em = (words: TemplateStringsArray, ...strong: readonly string[]): readonly ListenRun[] =>
  words
    .flatMap((text, index) =>
      index < strong.length
        ? [
            { text, strong: false },
            { text: strong[index] ?? '', strong: true },
          ]
        : [{ text, strong: false }]
    )
    .filter((run) => run.text.length > 0);

export interface ListenSectionCopy {
  readonly headline: string;
  /** Under the headline: every topic heard, and the authorities it was heard in. */
  readonly heard: (topics: Count, towns: Count) => string;
  /** In the views' place while nothing has been heard. */
  readonly nothingHeard: string;
  /** The switch, for a screen reader, and its two views. */
  readonly viewsLabel: string;
  readonly views: Readonly<Record<ListenView, string>>;
  /** The two pictures, for a screen reader. */
  readonly mapLabel: string;
  readonly cloudLabel: string;
  /** One town's bubble, for a screen reader: its count, and what was heard most (its colour). */
  readonly bubbleAria: (town: string, count: Count, category: string) => string;
  /** The map's legend: what a bubble's colour says, and the bubbles no slot colours. */
  readonly legendLabel: string;
  readonly legendRest: string;
  /** The selected town: its place, what was heard there, its share of the map. */
  readonly townRank: (rank: Count, towns: Count) => string;
  readonly townHeard: (count: Count, category: string) => readonly ListenRun[];
  readonly townShare: (share: string, towns: Count) => string;
  /**
   * A share the whole percent would round onto none or all though it is neither: under the least
   * percent printed, over the last (`least` and `most` as Intl writes them). Compact, to fit beside
   * a phrase; the Hebrew keeps the comparison left to right, as an expression is written.
   */
  readonly shareUnder: (least: string) => string;
  readonly shareOver: (most: string) => string;
  /** The selected category: the sentence after its figure, and how an example opens. */
  readonly categoryHeard: (
    count: Count,
    category: string,
    examples: boolean
  ) => readonly ListenRun[];
  /** How an example's place goes on after its town (the town prints isolated, in its own words). */
  readonly exampleWhen: (when: string) => string;
  /** The scroll cue, before and after the views have changed. */
  readonly cueForward: Readonly<Record<ListenView, string>>;
  readonly cueBack: Readonly<Record<ListenView, string>>;
  /** The control that pauses the cycle of the categories' examples, and the one that runs it. */
  readonly cyclePause: string;
  readonly cyclePlay: string;
  /** The door to the reader's own authority. */
  readonly desk: string;
}

export const LISTEN_SECTION_COPY: Record<Locale, ListenSectionCopy> = {
  he: {
    headline: 'אנחנו מאזינים לאזרחים בפייסבוק. בכל רשות, ובכנסת.',
    heard: (topics, towns) =>
      `${agree('he', topics, { one: 'נושא אחד נשמע', other: `${topics.text} נושאים נשמעו` })} ${agree(
        'he',
        towns,
        { one: 'ברשות אחת', other: `ב־${towns.text} רשויות` }
      )}.`,
    nothingHeard: 'עוד לא נשמע נושא. הנושא הראשון שיעלה בקבוצה ציבורית יופיע כאן.',
    viewsLabel: 'איך להציג',
    views: { phrases: 'משפטים', map: 'מפה' },
    mapLabel: 'מפת הרשויות: כל עיגול הוא רשות, וגודלו כמספר הנושאים שנשמעו בה',
    cloudLabel: 'הנושאים שנשמעו, כל אחד בגודל חלקו',
    bubbleAria: (town, count, category) =>
      `${town}, ${agree('he', count, { one: 'נושא אחד', other: `${count.text} נושאים` })}, הכי הרבה על ${category}`,
    legendLabel: 'הצבע: מה שנשמע הכי הרבה ברשות',
    legendRest: 'נושא אחר',
    townRank: (rank, towns) => `מקום ${rank.text} מתוך ${towns.text} רשויות`,
    townHeard: (count, category) =>
      count.value === 1
        ? em`${'נושא אחד'} נשמע כאן, על ${category}.`
        : em`${count.text} נושאים נשמעו כאן, הכי הרבה על ${category}.`,
    townShare: (share, towns) => `${share} ממה שנשמע ב־${towns.text} הרשויות שעל המפה`,
    shareUnder: (least) => `\u200E<${least}`,
    shareOver: (most) => `\u200E>${most}`,
    categoryHeard: (count, category, examples) => [
      ...(count.value === 1 ? em`נושא על ${category}.` : em`נושאים על ${category}.`),
      ...(examples ? em` למשל:` : []),
    ],
    exampleWhen: (when) => `, ${when}:`,
    cueForward: { phrases: 'גללו, והמשפטים יהפכו למפה', map: 'גללו, והמפה תהפוך למשפטים' },
    cueBack: { phrases: 'גללו למעלה כדי לחזור למשפטים', map: 'גללו למעלה כדי לחזור למפה' },
    cyclePause: 'עצירה',
    cyclePlay: 'להריץ את הנושאים',
    desk: 'לדסק של הרשות שלי',
  },
  en: {
    headline: 'We listen to citizens on Facebook. In every authority, and in the Knesset.',
    heard: (topics, towns) =>
      `${agree('en', topics, { one: 'One topic heard', other: `${topics.text} topics heard` })} ${agree(
        'en',
        towns,
        { one: 'in one authority', other: `in ${towns.text} authorities` }
      )}.`,
    nothingHeard: 'Nothing heard yet. The first topic raised in a public group will appear here.',
    viewsLabel: 'How to show it',
    views: { phrases: 'Phrases', map: 'Map' },
    mapLabel: 'The authorities: each circle is one, sized by the topics heard there',
    cloudLabel: 'The topics heard, each sized by its share',
    bubbleAria: (town, count, category) =>
      `${town}, ${agree('en', count, { one: 'one topic', other: `${count.text} topics` })}, most of all about ${category}`,
    legendLabel: 'Colour: what was heard most in the authority',
    legendRest: 'Another topic',
    townRank: (rank, towns) => `Ranked ${rank.text} of ${towns.text} authorities`,
    townHeard: (count, category) =>
      count.value === 1
        ? em`${'One'} topic heard here, about ${category}.`
        : em`${count.text} topics heard here, most of all about ${category}.`,
    townShare: (share, towns) =>
      `${share} of what was heard in the ${towns.text} authorities on the map`,
    shareUnder: (least) => `<${least}`,
    shareOver: (most) => `>${most}`,
    categoryHeard: (count, category, examples) => [
      ...(count.value === 1 ? em`topic about ${category}.` : em`topics about ${category}.`),
      ...(examples ? em` For example:` : []),
    ],
    exampleWhen: (when) => `, ${when}:`,
    cueForward: {
      phrases: 'Scroll, and the phrases become the map',
      map: 'Scroll, and the map becomes the phrases',
    },
    cueBack: {
      phrases: 'Scroll up to return to the phrases',
      map: 'Scroll up to return to the map',
    },
    cyclePause: 'Pause',
    cyclePlay: 'Cycle the topics',
    desk: "To my authority's desk",
  },
};
