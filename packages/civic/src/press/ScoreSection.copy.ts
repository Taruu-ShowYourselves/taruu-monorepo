/**
 * The words of the home's score section (docs/HOME_CANVAS_BUILD.md §4.4, canvas board
 * `Score-D-s6q3`): the headline, the two bodies a reader can switch between, and for each
 * body its overall score, its axes, how it earns its score, its call and its profiles.
 *
 * A line that carries a signed score is a `ScoreLine`: words and `{ score }` runs, so the
 * renderer sets each score through `ScoreText` (its sign kept before its digits in a Hebrew
 * line) and never as words. Every figure the section prints is read; this module holds no
 * figure of its own, only the scale anchors each axis's method defines.
 */

import type { Locale } from '../i18n/config';

/** The bodies the section scores: the Knesset, and the local authorities as a field. */
export type ScoreBodyKey = 'gov' | 'city';

/** The Knesset's axes (`government_civic_stats()`), in the order the section prints them. */
export type GovAxisKey = 'representation' | 'trust' | 'engagement' | 'agreement';

/** An authority's axes (`municipality_civic_stats()`), in the order the section prints them. */
export type CityAxisKey = 'engagement' | 'agreement' | 'satisfaction';

/** A figure an axis's panel can print, by what it counts. */
export type ScoreFigureKey =
  | 'matched'
  | 'agreed'
  | 'registered'
  | 'voted'
  | 'open'
  | 'ballots'
  | 'measured'
  | 'authorities'
  | 'average'
  | 'ratings';

/** A signed score inside a line of copy. */
export interface ScoreRun {
  readonly score: number;
}

/** A line of copy whose signed scores print as scores. */
export type ScoreLine = readonly (string | ScoreRun)[];

/** One part the overall score rests on, as its note names it. */
export interface WeightedPart {
  readonly name: string;
  /** Its weight, a whole percentage. */
  readonly percent: number;
  readonly measured: boolean;
}

export interface AxisCopy {
  readonly name: string;
  /** The question the axis answers, under its name. */
  readonly question: string;
  /** What the axis measures, at the top of its panel when it draws no picture. */
  readonly intro: string;
  /** What the panel's picture shows, in the intro's place when the picture prints. */
  readonly legend?: string;
  /** Why the axis has no score yet. */
  readonly unmeasured: string;
  /** What the printed score is, once measured. */
  readonly measured?: string;
  /** How the measured quantity becomes a score: the method's own anchors, where the board prints them. */
  readonly scale?: ScoreLine;
  /** The try-it control's inputs, each as the sentence its value makes. */
  readonly inputs: readonly ((value: number) => string)[];
}

export interface BodyCopy<Axis extends string> {
  /** Its button in the switch. */
  readonly label: string;
  /** What the overall score rests on, given its parts. */
  readonly restsOn: (parts: readonly WeightedPart[]) => string;
  /** Said once every part is measured. */
  readonly whole?: string;
  readonly axes: Readonly<Record<Axis, AxisCopy>>;
  readonly howTitle: string;
  readonly how: readonly string[];
  readonly profilesTitle: string;
  readonly profilesText: string;
}

export interface ScoreSectionCopy {
  readonly headline: string;
  /** The switch between the bodies, for a screen reader. */
  readonly bodiesLabel: string;
  readonly overallLabel: string;
  /** The overall score before it can be given. */
  readonly overallNone: string;
  /** Some parts measured: which are not, and which the overall rests on for now. */
  readonly partial: (missing: readonly string[], present: readonly string[]) => string;
  /** No part measured yet. */
  readonly noneMeasured: (parts: number) => string;
  /** The field of authorities: the overall is the median of those measured. */
  readonly medianOf: (measured: string) => string;
  /** No authority has an overall score yet. */
  readonly noAuthority: string;
  /** An axis with no measurement, in its chip. */
  readonly unmeasured: string;
  /** Before the scale line. */
  readonly scaleLead: string;
  readonly tryOpen: string;
  readonly tryClose: string;
  /** Before the score the reader's values give. */
  readonly tryResult: string;
  readonly figures: Readonly<Record<ScoreFigureKey, string>>;
  /** A figure the axis has no measurement for yet, in its place. */
  readonly noFigure: string;
  /** The matched topics' marks, for a screen reader (whole percentages). */
  readonly matchedAria: (alike: number, unlike: number) => string;
  /** The turnout dots, for a screen reader (a whole percentage). */
  readonly turnoutAria: (voted: number) => string;
  readonly cta: string;
  readonly bodies: {
    readonly gov: BodyCopy<GovAxisKey>;
    readonly city: BodyCopy<CityAxisKey>;
  };
}

/** Hebrew joins a list's last item with a bare vav. */
const heList = (items: readonly string[]): string =>
  items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} ו${items.at(-1)}`;

const enList = (items: readonly string[]): string =>
  items.length < 2
    ? items.join('')
    : items.length === 2
      ? `${items[0]} and ${items[1]}`
      : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`;

const heParts = (parts: readonly WeightedPart[]): string =>
  heList(parts.map((part) => `${part.name} (${part.percent}%)`));

const enParts = (parts: readonly WeightedPart[]): string =>
  enList(parts.map((part) => `${part.name.toLowerCase()} (${part.percent}%)`));

/* The scales' anchors are the methods' own: each axis maps its measured share onto
   -100..+100 (government_civic_stats, municipality_civic_stats). */
const RATING_SCALE_HE: ScoreLine = [
  'ממוצע 1 הוא ',
  { score: -100 },
  ', 3 הוא ',
  { score: 0 },
  ', ו־5 הוא ',
  { score: 100 },
  '.',
];
const RATING_SCALE_EN: ScoreLine = [
  'an average of 1 is ',
  { score: -100 },
  ', 3 is ',
  { score: 0 },
  ' and 5 is ',
  { score: 100 },
  '.',
];
const MAJORITY_SCALE_HE: ScoreLine = [
  'תיקו בכל השאלות הוא ',
  { score: -100 },
  ', רוב של 75% הוא ',
  { score: 0 },
  ', והסכמה מלאה היא ',
  { score: 100 },
  '.',
];
const MAJORITY_SCALE_EN: ScoreLine = [
  'a tie on every question is ',
  { score: -100 },
  ', a 75% majority is ',
  { score: 0 },
  ' and full agreement is ',
  { score: 100 },
  '.',
];

const rating = (value: number): string => value.toFixed(1);

export const SCORE_SECTION_COPY: Record<Locale, ScoreSectionCopy> = {
  he: {
    headline: 'הרשויות מקבלות ציון, וצוברות ניקוד לאורך כהונתן',
    bodiesLabel: 'את מי מודדים',
    overallLabel: 'הציון הכולל',
    overallNone: 'עוד לא ניתן',
    partial: (missing, present) =>
      `עוד אין ציון ${heList(missing.map((name) => `ל${name}`))}, ולכן הציון נשען כרגע על ${heList(present)} בלבד.`,
    noneMeasured: (parts) => (parts === 2 ? 'שניהם עוד לא נמדדו.' : 'אף אחד מהם עוד לא נמדד.'),
    medianOf: (measured) => `כאן: החציון של ${measured} הרשויות שנמדדו.`,
    noAuthority: 'אף רשות עוד לא נמדדה.',
    unmeasured: 'טרם',
    scaleLead: 'איך זה הופך לציון: ',
    tryOpen: 'נסו בעצמכם',
    tryClose: 'חזרה להיום',
    tryResult: 'זה נותן ציון של',
    figures: {
      matched: 'נושאים שהכריעו גם הכנסת וגם הציבור',
      agreed: 'מהם הכנסת הצביעה כמו הציבור',
      registered: 'רשומים',
      voted: 'מהם הצביעו',
      open: 'שאלות ארציות פתוחות להצבעה',
      ballots: 'קולות שנספרו בשאלות ארציות',
      measured: 'רשויות שנמדדו',
      authorities: 'רשויות בסך הכול',
      average: 'ציון ממוצע, מתוך 5',
      ratings: 'דירוגים עד היום',
    },
    noFigure: '—',
    matchedAria: (alike, unlike) =>
      `${alike}% מהנושאים: הכנסת הצביעה כמו הציבור. ${unlike}%: הכנסת הצביעה אחרת.`,
    turnoutAria: (voted) => `${voted}% מהאזרחים הרשומים הצביעו בשאלה ארצית.`,
    cta: 'להכריע ולהתחיל את הציון',
    bodies: {
      gov: {
        label: 'הממשלה והכנסת',
        restsOn: (parts) => `נשען רק על שני המקצועות שעוסקים בכנסת עצמה: ${heParts(parts)}.`,
        whole: 'מעורבות והסכמה מודדות את הציבור, ולכן לא נכנסות לציון.',
        axes: {
          representation: {
            name: 'ייצוגיות',
            question: 'האם הכנסת הצביעה כמו הציבור?',
            intro:
              'משווים כל הכרעה של הכנסת להכרעת הציבור על אותה הצעה. הציון הוא היחס בין הפעמים שהצביעו אותו דבר לפעמים שהצביעו אחרת.',
            legend:
              'כל עיגול הוא אחוז אחד מהנושאים שגם הכנסת וגם הציבור הכריעו בהם: ירוק כשהכנסת הצביעה כמו הציבור, אדום כשלא. הציון הוא היחס ביניהם.',
            unmeasured: 'אף הצבעה אזרחית עוד לא הגיעה להכרעה מול הכנסת.',
            inputs: [(alike) => `נניח שהכנסת הצביעה כמו הציבור ב־${alike} מתוך 10 נושאים`],
          },
          trust: {
            name: 'אמון',
            question: 'איך הציבור מדרג את חברי הכנסת?',
            intro: 'אזרחים נותנים לחברי הכנסת ציון מ־1 עד 5.',
            unmeasured: 'עוד לא פורסם אף דירוג.',
            scale: ['ציון ', ...RATING_SCALE_HE],
            inputs: [(average) => `נניח שהציון הממוצע הוא ${rating(average)}`],
          },
          engagement: {
            name: 'מעורבות',
            question: 'כמה מהרשומים הצביעו?',
            intro: 'מודדים כמה מהאזרחים הרשומים הצביעו בשאלה ארצית.',
            legend: 'כל עיגול הוא אחוז אחד מהאזרחים הרשומים. הוא נצבע כשהם מצביעים בשאלה ארצית.',
            unmeasured: 'עוד אין אזרחים רשומים, ולכן אין מה למדוד.',
            measured: 'כל מי שמצביע בשאלה ארצית מזיז אותו.',
            scale: [
              'אף אחד לא הצביע הוא ',
              { score: -100 },
              ', חצי מהרשומים הוא ',
              { score: 0 },
              ', וכולם הוא ',
              { score: 100 },
              '.',
            ],
            inputs: [(share) => `נניח ש־${share}% מהרשומים הצביעו`],
          },
          agreement: {
            name: 'הסכמה',
            question: 'עד כמה הציבור מסכים בינו לבין עצמו?',
            intro:
              'בכל שאלה ארצית בודקים כמה גדול הצד שקיבל יותר קולות, בעד או נגד. ככל שהרוב גדול יותר, הציבור מסכים יותר.',
            unmeasured: 'בלי קולות, אין מה למדוד.',
            scale: MAJORITY_SCALE_HE,
            inputs: [(majority) => `נניח שהצד הגדול מקבל ${majority}% בממוצע`],
          },
        },
        howTitle: 'איך הממשלה מקבלת ציון',
        how: [
          'הכנסת מצביעה על הצעה.',
          'הציבור מצביע על אותה הצעה ומכריע.',
          'משווים. הצביעו אותו דבר: הציון עולה. הצביעו אחרת: הציון יורד.',
        ],
        profilesTitle: 'הכירו כל חבר וחברת כנסת',
        profilesText: 'דף לכל אחד ואחת: התפקיד, הסיעה והציון. וגם ההצבעות שהציון נשען עליהן.',
      },
      city: {
        label: 'העירייה',
        restsOn: (parts) => `הציון של רשות נשען על ${heParts(parts)}.`,
        axes: {
          engagement: {
            name: 'מעורבות',
            question: 'כמה מהתושבים נרשמו והצביעו?',
            intro: 'חצי מהציון הוא כמה מתושבי הרשות נרשמו, וחצי הוא כמה מהנרשמים הצביעו.',
            unmeasured: 'המדידה נפתחת עם הקול הראשון שנספר ברשות.',
            measured: 'הציון כאן הוא החציון של הרשויות שנמדדו.',
            scale: [
              'אף תושב לא נרשם ולא הצביע הוא ',
              { score: -100 },
              '. נרשמו עשירית מהתושבים, וכל הנרשמים הצביעו: ',
              { score: 100 },
              '.',
            ],
            inputs: [
              (share) => `נניח ש־${share}% מהתושבים נרשמו`,
              (share) => `ו־${share}% מהנרשמים הצביעו`,
            ],
          },
          agreement: {
            name: 'הסכמה',
            question: 'עד כמה התושבים מסכימים ביניהם?',
            intro:
              'בכל שאלה ברשות בודקים כמה גדול הצד שקיבל יותר קולות. ככל שהרוב גדול יותר, התושבים מסכימים יותר.',
            unmeasured: 'בלי קולות, אין מה למדוד.',
            measured: 'הציון כאן הוא החציון של הרשויות שנמדדו.',
            scale: MAJORITY_SCALE_HE,
            inputs: [(majority) => `נניח שהצד הגדול מקבל ${majority}% בממוצע`],
          },
          satisfaction: {
            name: 'שביעות רצון',
            question: 'איך התושבים מדרגים את הרשות?',
            intro: 'כל תושב שנרשם נותן לרשות שלו ציון מ־1 עד 5.',
            unmeasured: 'עוד אף תושב לא דירג את הרשות שלו.',
            measured: 'הציון כאן הוא החציון של הרשויות שנמדדו.',
            scale: ['דירוג ', ...RATING_SCALE_HE],
            inputs: [(average) => `נניח שהדירוג הממוצע הוא ${rating(average)}`],
          },
        },
        howTitle: 'איך עירייה מקבלת ציון',
        how: [
          'תושבים נרשמים לרשות שלהם ומדרגים אותה.',
          'הם מצביעים על הנושאים שעל השולחן ברשות.',
          'מודדים כמה הצביעו, עד כמה הסכימו ואיך דירגו. מה שעוד לא נמדד לא נספר כאפס.',
        ],
        profilesTitle: 'הכירו את העירייה והמועצה',
        profilesText: 'לכל רשות יש דף משלה: הנושאים, ההצבעות והציון.',
      },
    },
  },
  en: {
    headline: 'Authorities get a score, and build it up over their term',
    bodiesLabel: 'Who is measured',
    overallLabel: 'The overall score',
    overallNone: 'Not given yet',
    partial: (missing, present) =>
      `${enList(missing)} ${missing.length === 1 ? 'has' : 'have'} no score yet, so for now the score rests on ${enList(present).toLowerCase()} alone.`,
    noneMeasured: (parts) =>
      parts === 2 ? 'Neither is measured yet.' : 'None of them is measured yet.',
    medianOf: (measured) => `Here: the median of the ${measured} authorities measured.`,
    noAuthority: 'No authority has been measured yet.',
    unmeasured: 'Not yet',
    scaleLead: 'How it becomes a score: ',
    tryOpen: 'Try it yourself',
    tryClose: 'Back to today',
    tryResult: 'That gives a score of',
    figures: {
      matched: 'topics both the Knesset and the public decided',
      agreed: 'of them the Knesset voted as the public did',
      registered: 'registered',
      voted: 'of them voted',
      open: 'national questions open to vote',
      ballots: 'votes counted on national questions',
      measured: 'authorities measured',
      authorities: 'authorities in all',
      average: 'average rating, of 5',
      ratings: 'ratings so far',
    },
    noFigure: '—',
    matchedAria: (alike, unlike) =>
      `${alike}% of the topics: the Knesset voted as the public did. ${unlike}%: it voted otherwise.`,
    turnoutAria: (voted) => `${voted}% of registered citizens voted on a national question.`,
    cta: 'Decide, and start the score',
    bodies: {
      gov: {
        label: 'The government and the Knesset',
        restsOn: (parts) =>
          `Rests only on the two subjects about the Knesset itself: ${enParts(parts)}.`,
        whole: 'Engagement and agreement measure the public, so they do not enter the score.',
        axes: {
          representation: {
            name: 'Representation',
            question: 'Did the Knesset vote as the public did?',
            intro:
              "Every Knesset decision is held against the public's decision on the same bill. The score is the balance of the times they voted alike against the times they did not.",
            legend:
              'Each circle is one percent of the topics both the Knesset and the public decided: green where the Knesset voted as the public did, red where it did not. The score is the balance between them.',
            unmeasured: 'No civic vote has reached a decision against the Knesset yet.',
            inputs: [(alike) => `Say the Knesset voted as the public on ${alike} of 10 topics`],
          },
          trust: {
            name: 'Trust',
            question: 'How does the public rate the Knesset members?',
            intro: 'Citizens rate Knesset members from 1 to 5.',
            unmeasured: 'No rating has been published yet.',
            scale: RATING_SCALE_EN,
            inputs: [(average) => `Say the average rating is ${rating(average)}`],
          },
          engagement: {
            name: 'Engagement',
            question: 'How many of those registered voted?',
            intro: 'How many registered citizens voted on a national question.',
            legend:
              'Each circle is one percent of registered citizens. It fills in when they vote on a national question.',
            unmeasured: 'No citizen is registered yet, so there is nothing to measure.',
            measured: 'Everyone who votes on a national question moves it.',
            scale: [
              'nobody voting is ',
              { score: -100 },
              ', half of those registered is ',
              { score: 0 },
              ' and all of them is ',
              { score: 100 },
              '.',
            ],
            inputs: [(share) => `Say ${share}% of those registered voted`],
          },
          agreement: {
            name: 'Agreement',
            question: 'How far does the public agree with itself?',
            intro:
              'On every national question, how large the side with more votes is, for or against. The larger the majority, the more the public agrees.',
            unmeasured: 'With no votes, there is nothing to measure.',
            scale: MAJORITY_SCALE_EN,
            inputs: [(majority) => `Say the larger side gets ${majority}% on average`],
          },
        },
        howTitle: 'How the government gets a score',
        how: [
          'The Knesset votes on a bill.',
          'The public votes on the same bill and decides.',
          'They are compared. Voted alike: the score rises. Voted otherwise: it falls.',
        ],
        profilesTitle: 'Meet every Knesset member',
        profilesText:
          'A page for each of them: the office, the faction and the score. And the votes the score rests on.',
      },
      city: {
        label: 'The municipality',
        restsOn: (parts) => `An authority's score rests on ${enParts(parts)}.`,
        axes: {
          engagement: {
            name: 'Engagement',
            question: 'How many residents registered and voted?',
            intro:
              "Half of the score is how many of the authority's residents registered, half how many of those registered voted.",
            unmeasured: 'It opens with the first vote counted in the authority.',
            measured: 'The score here is the median of the authorities measured.',
            scale: [
              'no resident registered or voting is ',
              { score: -100 },
              '. A tenth of the residents registered, every one of them voting: ',
              { score: 100 },
              '.',
            ],
            inputs: [
              (share) => `Say ${share}% of the residents registered`,
              (share) => `and ${share}% of those registered voted`,
            ],
          },
          agreement: {
            name: 'Agreement',
            question: 'How far do the residents agree with each other?',
            intro:
              'On every local question, how large the side with more votes is. The larger the majority, the more the residents agree.',
            unmeasured: 'With no votes, there is nothing to measure.',
            measured: 'The score here is the median of the authorities measured.',
            scale: MAJORITY_SCALE_EN,
            inputs: [(majority) => `Say the larger side gets ${majority}% on average`],
          },
          satisfaction: {
            name: 'Satisfaction',
            question: 'How do the residents rate their authority?',
            intro: 'Every resident who registers rates their authority from 1 to 5.',
            unmeasured: 'No resident has rated their authority yet.',
            measured: 'The score here is the median of the authorities measured.',
            scale: RATING_SCALE_EN,
            inputs: [(average) => `Say the average rating is ${rating(average)}`],
          },
        },
        howTitle: 'How a municipality gets a score',
        how: [
          'Residents register with their authority and rate it.',
          "They vote on the topics on the authority's table.",
          'How many voted, how far they agreed and how they rated are measured. What is not measured yet never counts as zero.',
        ],
        profilesTitle: 'Meet the municipality and its council',
        profilesText: 'Every authority has its own page: its topics, its ballots and its score.',
      },
    },
  },
};
