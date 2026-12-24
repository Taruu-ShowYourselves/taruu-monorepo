/**
 * The words of the home's people section (docs/HOME_CANVAS_BUILD.md §4.5): the seam's line, then
 * "who represents you?" - the tabs, the seats by faction, the member and authority rows, the hint
 * that explains the dial in the roster's own terms, the house's page and the source line. Every
 * figure arrives as a `Count` read by the piece; nothing here states a number of its own. Pure: no
 * React.
 */
import type { LocalAuthorityKind } from '@sync/shared/contracts';
import type { Locale } from '../i18n/config';
import { agree, type Count } from '../living-consensus/civic-format';

export type PeopleTab = 'members' | 'authorities';

export interface PeopleCopy {
  /** The seam that opens the section. */
  readonly seam: string;
  readonly title: string;
  readonly lede: string;
  /** The tabs' group, for a screen reader. */
  readonly tabsLabel: string;
  readonly tabs: Readonly<Record<PeopleTab, string>>;
  /** The search field of each tab: its placeholder and its name. */
  readonly search: Readonly<Record<PeopleTab, string>>;
  /** The chamber's section, for a screen reader. */
  readonly chamberLabel: (term: Count | null) => string;
  /** Beside the seat figure: whose seats it counts. */
  readonly seatsOfHouse: (term: Count | null) => string;
  readonly seatsOfFaction: (faction: string) => string;
  readonly seatsUnseated: string;
  /** The chamber read aloud: the figure and what it counts. */
  readonly chamberAria: (seats: Count, label: string) => string;
  /** The chamber's tip: what a dot is, the order, and that the list filters. */
  readonly chamberHint: (seats: Count) => string;
  readonly chamberHintLabel: string;
  readonly factionsLabel: string;
  readonly allFactions: string;
  /** Persons on the roster who hold no seat this term. */
  readonly unseated: string;
  /** A seat holder whose faction the roster does not name. */
  readonly noFaction: string;
  /** Over the rows: how many print of how many match. */
  readonly shown: (shown: Count, found: Count) => string;
  /** A control's name with its count, as a screen reader says it. */
  readonly labelWithCount: (label: string, count: Count) => string;
  readonly noneFound: string;
  /** A tab whose read returned no rows at all. */
  readonly empty: Readonly<Record<PeopleTab, string>>;
  /** A tab where no row carries a score yet: said once, in place of a dial per row. */
  readonly noneScored: Readonly<Record<PeopleTab, string>>;
  readonly showAll: (found: Count) => string;
  /** The dial: its value read aloud, and the unmeasured word inside it. */
  readonly dialAria: (score: string) => string;
  readonly dialUnmeasured: string;
  readonly dialUnmeasuredAria: string;
  /** The hint beside the rows: what the dial shows, in the roster's terms. */
  readonly dialHintLabel: string;
  readonly dialHint: (attendanceOnly: Count, members: Count) => string;
  /** The row's line: an office and its portfolio. */
  readonly officeWithPortfolio: (office: string, portfolio: string) => string;
  /** The row's line: the parts it joins. */
  readonly lineOf: (parts: readonly string[]) => string;
  readonly authorityKinds: Readonly<Record<LocalAuthorityKind, string>>;
  readonly residents: (residents: Count) => string;
  /** The house's own page, under the member rows. */
  readonly house: { readonly title: string; readonly text: string; readonly cta: string };
  /** The source line: the date the list is true for, and the word before its links. */
  readonly sourceAsOf: (day: string) => string;
}

const listOf = (locale: Locale, parts: readonly string[]): string =>
  new Intl.ListFormat(locale, { style: 'short', type: 'unit' }).format(parts);

export const PEOPLE_COPY: Readonly<Record<Locale, PeopleCopy>> = {
  he: {
    seam: 'מאחורי כל ציון עומדים אנשים.',
    title: 'מי מייצג אתכם?',
    lede: 'לכל נבחר ציבור ולכל רשות יש דף משלהם: מי הם, מה הם עשו, איך הם הצביעו והציון שלהם.',
    tabsLabel: 'מה לחפש',
    tabs: { members: 'חברי הכנסת', authorities: 'הרשויות' },
    search: { members: 'חיפוש לפי שם או תפקיד', authorities: 'חיפוש לפי שם הרשות' },
    chamberLabel: (term) => (term ? `הכנסת ה־${term.text} לפי סיעות` : 'הכנסת לפי סיעות'),
    seatsOfHouse: (term) => (term ? `מושבים בכנסת ה־${term.text}` : 'מושבים בכנסת'),
    seatsOfFaction: (faction) => `מושבים לסיעת ${faction}`,
    seatsUnseated: 'על הרשימה, בלי מושב בכנסת',
    chamberAria: (seats, label) => `${seats.text} ${label}`,
    chamberHint: (seats) =>
      `כל עיגול הוא מושב אחד מתוך ${seats.text}. הסיעות מסודרות לפי הרשימה, מימין לשמאל. לחיצה על סיעה ברשימה שליד מסננת את המושבים ואת החברים שלמטה.`,
    chamberHintLabel: 'איך לקרוא את המושבים',
    factionsLabel: 'סינון לפי סיעה',
    allFactions: 'כולם',
    unseated: 'בלי מושב בכנסת',
    noFaction: 'בלי סיעה',
    shown: (shown, found) => `מוצגים ${shown.text} מתוך ${found.text}`,
    labelWithCount: (label, count) => `${label}, ${count.text}`,
    noneFound: 'לא נמצאו תוצאות.',
    empty: {
      members: 'רשימת חברי הכנסת עוד לא פורסמה.',
      authorities: 'רשימת הרשויות עוד לא פורסמה.',
    },
    noneScored: {
      members: 'עוד אין ציון לאף חבר כנסת.',
      authorities: 'עוד אין ציון לאף רשות.',
    },
    showAll: (found) => `להציג את כל ה־${found.text}`,
    dialAria: (score) => `הציון הכולל: ${score}, בסולם ממינוס 100 עד פלוס 100`,
    dialUnmeasured: 'טרם',
    dialUnmeasuredAria: 'הציון הכולל: טרם, עוד אין נתונים',
    dialHintLabel: 'מה הציון ליד השם?',
    dialHint: (attendanceOnly, members) =>
      [
        'הציון ליד כל שם הוא הציון הכולל, ממינוס 100 משמאל עד פלוס 100 מימין, ו־0 למעלה.',
        'הוא נבנה ממה שכבר נמדד: ייצוג, כמה פעמים הצביעו כמו הציבור כאן; נוכחות, בכמה מההצבעות במליאה נרשמה להם עמדה; ואמון, הדירוג של אזרחים מאומתים. ציר שעוד לא נמדד לא נספר.',
        attendanceOnly.value > 0
          ? `היום הציון של ${attendanceOnly.text} מתוך ${members.text} נשען על נוכחות בלבד.`
          : '',
        'ירוק כשהציון חיובי בבירור, אדום כשהוא שלילי בבירור. ״טרם״: עוד אין ציר מדוד.',
      ]
        .filter(Boolean)
        .join(' '),
    officeWithPortfolio: (office, portfolio) => `${office}, ${portfolio}`,
    lineOf: (parts) => listOf('he', parts),
    authorityKinds: {
      municipality: 'עירייה',
      local_council: 'מועצה מקומית',
      regional_council: 'מועצה אזורית',
      settlement: 'יישוב',
    },
    residents: (residents) =>
      `${residents.text} ${agree('he', residents, { one: 'תושב', other: 'תושבים' })}`,
    house: {
      title: 'ומה הציון של הכנסת כולה?',
      text: 'הכנסת כגוף אחד: הציון, הצירים שהוא בנוי מהם, וכל הצבעה מול הציבור.',
      cta: 'לדף הכנסת',
    },
    sourceAsOf: (day) => `הרשימה נכונה ל־${day}. מקור:`,
  },
  en: {
    seam: 'Behind every score there are people.',
    title: 'Who represents you?',
    lede: 'Every elected official and every authority has a page of its own: who they are, what they did, how they voted, and their score.',
    tabsLabel: 'What to look for',
    tabs: { members: 'Members of Knesset', authorities: 'Authorities' },
    search: { members: 'Search by name or office', authorities: 'Search by authority' },
    chamberLabel: (term) =>
      term ? `The ${ordinal(term.value)} Knesset by faction` : 'The Knesset by faction',
    seatsOfHouse: (term) =>
      term ? `seats in the ${ordinal(term.value)} Knesset` : 'seats in the Knesset',
    seatsOfFaction: (faction) => `seats for ${faction}`,
    seatsUnseated: 'on the roster, without a seat',
    chamberAria: (seats, label) => `${seats.text} ${label}`,
    chamberHint: (seats) =>
      `Each dot is one seat of ${seats.text}. Factions run in list order from the left. Choosing a faction in the list beside filters the seats and the members below.`,
    chamberHintLabel: 'How to read the seats',
    factionsLabel: 'Filter by faction',
    allFactions: 'Everyone',
    unseated: 'No seat in the Knesset',
    noFaction: 'No faction',
    shown: (shown, found) => `Showing ${shown.text} of ${found.text}`,
    labelWithCount: (label, count) => `${label}, ${count.text}`,
    noneFound: 'Nothing found.',
    empty: {
      members: 'The roster has not been published yet.',
      authorities: 'The list of authorities has not been published yet.',
    },
    noneScored: {
      members: 'No member has a score yet.',
      authorities: 'No authority has a score yet.',
    },
    showAll: (found) => `Show all ${found.text}`,
    dialAria: (score) => `Overall score: ${score}, on a scale from −100 to +100`,
    dialUnmeasured: 'Not yet',
    dialUnmeasuredAria: 'Overall score: not yet, no data',
    dialHintLabel: 'What is the score beside the name?',
    dialHint: (attendanceOnly, members) =>
      [
        'The score beside each name is the overall score, from −100 on the left to +100 on the right, 0 at the top.',
        'It is built from what has been measured: representation, how often they voted the way the public here did; attendance, the share of plenum votes in which they took a side; and trust, the rating verified citizens give. An axis not yet measured does not count.',
        attendanceOnly.value > 0
          ? `Today, for ${attendanceOnly.text} of ${members.text} it rests on attendance alone.`
          : '',
        'Green when clearly positive, red when clearly negative. “Not yet”: no axis measured.',
      ]
        .filter(Boolean)
        .join(' '),
    officeWithPortfolio: (office, portfolio) => `${office}, ${portfolio}`,
    lineOf: (parts) => listOf('en', parts),
    authorityKinds: {
      municipality: 'Municipality',
      local_council: 'Local council',
      regional_council: 'Regional council',
      settlement: 'Settlement',
    },
    residents: (residents) =>
      `${residents.text} ${agree('en', residents, { one: 'resident', other: 'residents' })}`,
    house: {
      title: 'And the score of the Knesset as a whole?',
      text: 'The Knesset as one body: its score, the axes it is built from, and every vote against the public’s.',
      cta: 'To the Knesset’s page',
    },
    sourceAsOf: (day) => `The list is correct as of ${day}. Source:`,
  },
};

/** "25th": the term as English writes it. */
function ordinal(value: number): string {
  const suffix: Partial<Record<Intl.LDMLPluralRule, string>> = { one: 'st', two: 'nd', few: 'rd' };
  const rule = new Intl.PluralRules('en', { type: 'ordinal' }).select(value);
  return `${value}${suffix[rule] ?? 'th'}`;
}
