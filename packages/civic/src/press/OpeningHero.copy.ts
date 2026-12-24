/**
 * The hero's words (docs/HOME_CANVAS_BUILD.md §4.1, docs/HOME_VOTE_DESK.md
 * §2 Hero). The opening follows the design canvas: its eyebrow, its headline
 * with its stress, and the paper's standfirst (`OPENING_COPY`) with the runs
 * the canvas sets in bold; its call is the paper's, beside the way to how it
 * works. The chambers, the trend, the arrivals and their rate speak the
 * desk's words (`VOTE_DESK_COPY`). The section's name is the masthead's
 * tagline. Pure: no React.
 */
import type { Locale } from '../i18n/config';
import type { ChamberKind } from '../living-consensus/chamber';
import { agree, type Count } from '../living-consensus/civic-format';
import { MASTHEAD_COPY } from './Masthead.copy';
import { OPENING_COPY, plainOf } from './thesisBeats';
import { VOTE_DESK_COPY, type DeskScope } from './VoteDesk.copy';

/**
 * `text` with each of `runs` marked as stress (`*run*`, the copy's emphasis
 * grammar): the hero names which runs of a sentence it sets in bold without
 * writing the sentence a second time. A run the text does not hold is left
 * out, so a rewritten sentence loses its stress, never its words.
 */
export const stressRuns = (text: string, runs: readonly string[]): string =>
  runs.reduce(
    (marked, run) => (run && marked.includes(run) ? marked.replace(run, `*${run}*`) : marked),
    text
  );

/** Any run of white space a line may break at: every space but the no-break ones. */
const BREAKS = /[^\S\u00a0\u202f]+/u;

/**
 * A line's unbreakable runs, without its stress marks, each once: what a
 * fitted headline measures. A no-break space (U+00A0, U+202F) holds two
 * words together as one run, the way the copy keeps a phrase on one line.
 */
export const wordsOf = (text: string): readonly string[] => [
  ...new Set(
    plainOf(text)
      .split(BREAKS)
      .filter((word) => word.length > 0)
  ),
];

export interface OpeningHeroCopy {
  /** The section's accessible name: the masthead's tagline. */
  readonly label: string;
  /** Above the headline. */
  readonly kicker: string;
  /** The opening's line; `*text*` is its stress, set in the accent. */
  readonly headline: string;
  /** The paper's standfirst; `*text*` is set in bold. */
  readonly lead: string;
  /** The filled action: down to the ballot. */
  readonly cta: string;
  /** The quiet action beside it. */
  readonly howItWorks: { readonly label: string; readonly href: string };
  /** Over the two chambers. */
  readonly leadingTitle: string;
  /**
   * Over each chamber, the house it stands for. By scope, not by seating: a
   * council seated per hundred voters is still the councils' chamber.
   */
  readonly scopeHeads: Readonly<Record<DeskScope, string>>;
  /** A chamber read aloud: its name, the ballot, and the split. */
  readonly chamberAria: (chamber: string, title: string, split: string) => string;
  readonly publicChamber: Readonly<Record<ChamberKind, string>>;
  readonly voters: (count: Count) => string;
  readonly trendTitle: (hours: Count) => string;
  readonly trendAria: (first: number, last: number) => string;
  readonly arrivalsTitle: string;
  /** Under a chamber: the answers that landed on its ballot in the last minute. */
  readonly arrivalsSummary: (count: Count) => string;
  readonly demoMark: string;
  /** While the record's ballots are being read. */
  readonly waiting: string;
  /** The day's live figure on the board's head: the answers today, or what is open now. */
  readonly dayPulse: (count: Count) => string;
  readonly openNow: (count: Count) => string;
  /**
   * The stage's pause on everything live, at the ticker's end: its face. Its name is the bar's
   * switch's (`BENTO_COPY.liveToggle`, which begins with this face); `aria-pressed` says it holds.
   */
  readonly livePause: string;
  /** The strip of what is heard, across the panel's foot. */
  readonly heard: HeardStripCopy;
}

export interface HeardStripCopy {
  readonly title: string;
  /** Every topic heard, from the residents' groups. */
  readonly total: (count: Count) => string;
  /** A category's topics. */
  readonly topics: (count: Count) => string;
  /** Its share of every topic heard. */
  readonly share: (percent: Count) => string;
  /** A heard topic's words, quoted. */
  readonly quote: (title: string) => string;
  /** The strip's own turning, paused and running. */
  readonly pause: string;
  readonly play: string;
}

type HeroOwnCopy = Pick<
  OpeningHeroCopy,
  | 'kicker'
  | 'headline'
  | 'howItWorks'
  | 'leadingTitle'
  | 'scopeHeads'
  | 'chamberAria'
  | 'livePause'
  | 'heard'
> & {
  /** The runs of the standfirst the canvas sets in bold. */
  readonly leadStress: readonly string[];
};

/** The hero in one edition: the house's words, read from their modules, and its own. */
const heroCopyOf = (locale: Locale, { leadStress, ...own }: HeroOwnCopy): OpeningHeroCopy => {
  const opening = OPENING_COPY[locale];
  const desk = VOTE_DESK_COPY[locale];
  return {
    label: MASTHEAD_COPY[locale].tagR,
    lead: stressRuns(opening.standfirst, leadStress),
    cta: opening.cta,
    publicChamber: desk.publicChamber,
    voters: desk.voters,
    trendTitle: desk.trendTitle,
    trendAria: desk.trendAria,
    arrivalsTitle: desk.arrivalsTitle,
    arrivalsSummary: desk.arrivalsSummary,
    demoMark: desk.demoMark,
    waiting: desk.waiting,
    dayPulse: desk.pulse,
    openNow: desk.openNow,
    ...own,
  };
};

export const OPENING_HERO_COPY: Record<Locale, OpeningHeroCopy> = {
  he: heroCopyOf('he', {
    kicker: 'דמוקרטיה מונחית אזרח',
    // "כדי לעשות" is one run (a no-break space), as the canvas sets its line.
    headline: 'אנחנו כאן כדי\u00a0לעשות *דמוקרטיה*.',
    leadStress: ['אזרחים מצביעים', 'רוב אזרחי', 'מנדט שהרשויות מחויבות לכבד'],
    howItWorks: { label: 'איך זה עובד', href: 'how-it-works' },
    leadingTitle: 'ההצבעות הפתוחות עם הכי הרבה מצביעים',
    scopeHeads: { knesset: 'כנסת ישראל', municipal: 'מועצות מקומיות' },
    chamberAria: (chamber, title, split) => `${chamber}: ${title}. ${split}`,
    livePause: 'עצירה',
    heard: {
      title: 'על מה מדברים ברשויות',
      total: (count) => `${count.text} נושאים מקבוצות התושבים`,
      topics: (count) => agree('he', count, { one: 'נושא אחד', other: `${count.text} נושאים` }),
      share: (percent) => `${percent.text}%`,
      quote: (title) => `“${title}”`,
      pause: 'עצירת הנושאים',
      play: 'הפעלת הנושאים',
    },
  }),
  en: heroCopyOf('en', {
    kicker: 'Citizen-led democracy',
    headline: 'We are here to do *democracy*.',
    leadStress: ['Civilians vote', 'civilian majorities', 'one the authorities must honour'],
    howItWorks: { label: 'How it works', href: 'how-it-works' },
    leadingTitle: 'The open votes with the most voters',
    scopeHeads: { knesset: 'The Knesset', municipal: 'Local councils' },
    chamberAria: (chamber, title, split) => `${chamber}: ${title}. ${split}`,
    livePause: 'Pause',
    heard: {
      title: 'What the authorities are talking about',
      total: (count) =>
        agree('en', count, {
          one: 'One topic from residents’ groups',
          other: `${count.text} topics from residents’ groups`,
        }),
      topics: (count) => agree('en', count, { one: 'one topic', other: `${count.text} topics` }),
      share: (percent) => `${percent.text}%`,
      quote: (title) => `“${title}”`,
      pause: 'Pause the topics',
      play: 'Play the topics',
    },
  }),
};
