/**
 * The mechanism's five steps (/how-it-works, docs/SITE_BENTO_LIVE.md §6):
 * what is heard in a town, put to a vote, decided by its residents and
 * carried to its authority, told as the reader scrolls. Each step names
 * what it does and the record's figure for it; no step carries a number of
 * its own, the page reads them.
 */

import type { Locale } from '../i18n/config';

/** The five steps, in the mechanism's order. */
export const MECHANISM_STEPS = ['listen', 'heard', 'vote', 'decide', 'carry'] as const;
export type MechanismStep = (typeof MECHANISM_STEPS)[number];

export interface MechanismStepCopy {
  readonly name: string;
  readonly line: string;
  /** Beside the step's figure: what it counts. */
  readonly figureLabel: string;
}

export interface MechanismStoryCopy {
  readonly kicker: string;
  readonly title: string;
  /** The sheet's name for assistive tech. */
  readonly label: string;
  readonly steps: Readonly<Record<MechanismStep, MechanismStepCopy>>;
}

export const MECHANISM_STORY_COPY: Record<Locale, MechanismStoryCopy> = {
  he: {
    kicker: 'המנגנון · חמישה צעדים',
    title: 'ממה שנשמע ברחוב, עד הרשות.',
    label: 'המנגנון בחמישה צעדים',
    steps: {
      listen: {
        name: 'מקשיבים',
        line: 'המערכת עוקבת אחרי הקבוצות הציבוריות של כל רשות, ואוספת את מה שהתושבים מעלים.',
        figureLabel: 'קבוצות ציבוריות במעקב',
      },
      heard: {
        name: 'נשמע',
        line:
          'נושא שחוזר בדיון נרשם כנושא שנשמע, עם הרשות, התחום והתגובות שעורר. ' +
          'זו עוד לא הצבעה.',
        figureLabel: 'נושאים נשמעו',
      },
      vote: {
        name: 'עולה להצבעה',
        line: 'נושא שנשמע נפתח כהצבעה ברשות שלו, עם מועד סגירה.',
        figureLabel: 'הצבעות פתוחות עכשיו',
      },
      decide: {
        name: 'מכריעים',
        line:
          'תושבים מאומתים מצביעים, קול אחד לתושב. בסגירה כל הצבעה נחתמת במצבה: ' +
          'הוכרעה, תיקו, או נסגרה ללא מענה.',
        figureLabel: 'הצבעות נסגרו',
      },
      carry: {
        name: 'מגיע לרשות',
        line:
          'רוב שהוכרע נכנס למנדט האזרחי ונמסר לרשות, והציון שלה עולה או יורד ' +
          'לפי מה שעשתה איתו.',
        figureLabel: 'הכרעות במנדט',
      },
    },
  },
  en: {
    kicker: 'THE MECHANISM · FIVE STEPS',
    title: 'From what is heard in the street to the authority.',
    label: 'The mechanism in five steps',
    steps: {
      listen: {
        name: 'We listen',
        line: "The system follows each authority's public groups and gathers what residents raise.",
        figureLabel: 'Public groups followed',
      },
      heard: {
        name: 'Heard',
        line:
          'A topic residents keep raising is recorded as heard, with its town, its field ' +
          'and the reactions it drew. It is not a vote yet.',
        figureLabel: 'Topics heard',
      },
      vote: {
        name: 'Put to a vote',
        line: 'A heard topic opens as a vote in its own authority, with a closing date.',
        figureLabel: 'Votes open now',
      },
      decide: {
        name: 'Residents decide',
        line:
          'Verified residents vote, one ballot each. At its close every vote is stamped ' +
          'with its state: decided, tied, or closed without an answer.',
        figureLabel: 'Votes closed',
      },
      carry: {
        name: 'Carried to the authority',
        line:
          'A decided majority enters the civic mandate and goes to the authority, whose ' +
          'score rises or falls with what it does with it.',
        figureLabel: 'Decisions in the mandate',
      },
    },
  },
};
