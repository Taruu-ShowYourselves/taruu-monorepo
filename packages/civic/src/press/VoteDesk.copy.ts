/**
 * The vote desk's words (docs/HOME_VOTE_DESK.md §6). Counts arrive as
 * `Count`, so every counted word agrees with its number; times arrive
 * formatted. Answer labels are the ballot's own options, never written here.
 */
import type { Locale } from '../i18n/config';
import { agree, type Count } from '../living-consensus/civic-format';
import type { ChamberKind } from '../living-consensus/chamber';
import type { DeskStage } from '../living-consensus/demo-desk';

export type DeskScope = 'knesset' | 'municipal';

export interface VoteDeskCopy {
  /** The desk's title, and its way to every vote. */
  readonly title: string;
  readonly allVotes: string;
  /** The card's cue: a press scrolls on to the ballot's data, under the desk. */
  readonly cue: string;
  readonly scopes: Readonly<Record<DeskScope, string>>;
  readonly scopesLabel: string;
  readonly pulse: (count: Count) => string;
  /** The record's live figure on the desk's line: the ballots open now. */
  readonly openNow: (count: Count) => string;
  readonly demoMark: string;
  readonly stages: Readonly<Record<DeskStage, string>>;
  /** `left` arrives as the relative phrase itself ("in 4 days", `formatTimeLeft`). */
  readonly closes: (left: string) => string;
  readonly answersLabel: string;
  /** After answering: the answer given, said once when it lands. */
  readonly answered: (label: string) => string;
  /** The share of voters who gave the same answer: live, so it is shown, not announced. */
  readonly agreed: (percent: number) => string;
  /** A choice on the record that is not counted yet. */
  readonly chosen: (label: string) => string;
  /** What it takes for a choice on the record to count. */
  readonly toCount: string;
  readonly casting: string;
  /** Under an answer, per source: kept on the device (demo), or recorded. */
  readonly kept: Readonly<Record<'demo' | 'record', string>>;
  readonly signIn: string;
  readonly next: string;
  /** The run's end (docs/UI_DELIGHT.md §5.4): every ballot in the scope answered. */
  readonly runDone: (count: number) => string;
  /** The end's way onward: the briefing, open at the results. */
  readonly toGround: string;
  readonly previous: string;
  readonly position: (at: number, of: number) => string;
  readonly empty: (scope: string) => string;
  /** The empty desk's one line of help, and its two ways on. */
  readonly emptyHelp: string;
  readonly emptySwitch: (scope: string) => string;
  readonly emptyArchive: string;
  /** While the record's ballots are being read. */
  readonly waiting: string;
  readonly voters: (count: Count) => string;
  /** The split stays veiled until the visitor answers. */
  readonly veil: string;
  readonly publicChamber: Readonly<Record<ChamberKind, string>>;
  readonly actualChamber: string;
  /** The legend's columns: the public's seats, and the chamber's own vote. */
  readonly legendPublic: string;
  readonly legendChamber: string;
  /** On a side card the visitor has answered. */
  readonly teaserAnswered: string;
  readonly spotlightLabel: string;
  readonly seats: (count: Count) => string;
  readonly absent: string;
  readonly cutsTitle: string;
  readonly cutsLabel: string;
  /** The cuts' tab that prints the answers on the map, town by town. */
  readonly locationTab: string;
  readonly placesAria: (towns: Count) => string;
  readonly placesNote: string;
  readonly withheld: string;
  readonly ofVoters: (percent: number) => string;
  readonly trendTitle: (hours: Count) => string;
  readonly trendAria: (first: number, last: number) => string;
  readonly arrivalsTitle: string;
  readonly arrivalAge: (age: string) => string;
  /** An arrival on a ballot the visitor has not answered: its answer stays veiled. */
  readonly arrivalVeiled: string;
  readonly arrivalsSummary: (count: Count) => string;
  readonly queueTitle: string;
}

export const VOTE_DESK_COPY: Record<Locale, VoteDeskCopy> = {
  he: {
    title: 'על השולחן עכשיו',
    allVotes: 'לכל ההצבעות',
    cue: 'גללו לנתוני ההצבעה',
    scopes: { knesset: 'כנסת ישראל', municipal: 'הרשויות המקומיות' },
    scopesLabel: 'איזה הצבעות להציג',
    pulse: (count) => `${count.text} ${agree('he', count, { one: 'קול', other: 'קולות' })} היום`,
    openNow: (count) =>
      `${count.text} ${agree('he', count, { one: 'הצבעה פתוחה', other: 'הצבעות פתוחות' })} עכשיו`,
    demoMark: 'נתוני הדגמה',
    stages: {
      preliminary: 'קריאה טרומית',
      first: 'קריאה ראשונה',
      committee: 'בדיון בוועדה',
    },
    closes: (left) => `נסגרת ${left}`,
    answersLabel: 'ההצבעה שלך',
    answered: (label) => `הצבעת ${label}.`,
    agreed: (percent) => `${percent}% מהמצביעים הצביעו כמוך.`,
    chosen: (label) => `בחרת ${label}. ההצבעה עוד לא נספרה.`,
    toCount: 'כדי שההצבעה תיספר צריך להתחבר ולאמת תושבות.',
    casting: 'ההצבעה נשלחת…',
    kept: {
      demo: 'זו הדגמה: ההצבעה נשמרת רק במכשיר הזה.',
      record: 'ההצבעה נרשמה ונספרה.',
    },
    signIn: 'להתחברות',
    next: 'להצבעה הבאה',
    runDone: (count) => `ענית על כל ${count} ההצבעות.`,
    toGround: 'לתמונה המלאה',
    previous: 'להצבעה הקודמת',
    position: (at, of) => `${at} מתוך ${of}`,
    empty: (scope) => `אין כרגע הצבעות פתוחות ב${scope}`,
    emptyHelp: 'הצבעות חדשות נפתחות כל שבוע. בינתיים אפשר להצביע במקום אחר.',
    emptySwitch: (scope) => `להצבעות ב${scope}`,
    emptyArchive: 'לכל ההצבעות',
    waiting: 'טוענים את ההצבעות הפתוחות…',
    voters: (count) => `${count.text} ${agree('he', count, { one: 'מצביע', other: 'מצביעים' })}`,
    veil: 'התוצאות נפתחות אחרי שמצביעים, כדי שלא ישפיעו על ההחלטה.',
    publicChamber: {
      knesset: 'אם הציבור היה הכנסת',
      council: 'אם המועצה הייתה מצביעה כמו התושבים',
      hundred: 'מכל 100 מצביעים',
    },
    actualChamber: 'איך הצביעה הכנסת',
    legendPublic: 'הציבור',
    legendChamber: 'הכנסת',
    teaserAnswered: 'הצבעת',
    spotlightLabel: 'הצבעות פתוחות',
    seats: (count) => `${count.text} ${agree('he', count, { one: 'מושב', other: 'מושבים' })}`,
    absent: 'לא הצביעו',
    cutsTitle: 'מי מצביע מה',
    cutsLabel: 'פילוח לפי',
    locationTab: 'מיקום',
    placesAria: (towns) => `התשובות על המפה, ב־${towns.text} היישובים הגדולים`,
    placesNote: 'עיגול גדול יותר: יותר מצביעים. הצבע: הרוב ביישוב.',
    withheld: 'מעט מדי קולות להצגה',
    ofVoters: (percent) => `${percent}% מהמצביעים`,
    trendTitle: (hours) => `התמיכה ב${hours.value === 1 ? 'שעה' : `־${hours.text} השעות`} האחרונות`,
    trendAria: (first, last) => `התמיכה עברה מ־${first}% ל־${last}%`,
    arrivalsTitle: 'קולות נכנסים',
    arrivalAge: (age) => `גילאי ${age}`,
    arrivalVeiled: 'קול חדש',
    arrivalsSummary: (count) => `${count.text} קולות חדשים בדקה האחרונה`,
    queueTitle: 'עוד הצבעות פתוחות',
  },
  en: {
    title: 'On the table now',
    allVotes: 'All votes',
    cue: 'Scroll to the vote’s data',
    scopes: { knesset: 'Knesset', municipal: 'Local authorities' },
    scopesLabel: 'Which votes to show',
    pulse: (count) => `${count.text} ${agree('en', count, { one: 'vote', other: 'votes' })} today`,
    openNow: (count) =>
      `${count.text} ${agree('en', count, { one: 'open vote', other: 'open votes' })} now`,
    demoMark: 'Demo data',
    stages: {
      preliminary: 'Preliminary reading',
      first: 'First reading',
      committee: 'In committee',
    },
    closes: (left) => `Closes ${left}`,
    answersLabel: 'Your vote',
    answered: (label) => `You voted ${label}.`,
    agreed: (percent) => `${percent}% of voters agree with you.`,
    chosen: (label) => `You chose ${label}. It is not counted yet.`,
    toCount: 'To count your vote, sign in and verify your residency.',
    casting: 'Sending your vote…',
    kept: {
      demo: 'This is a demo: your vote is kept on this device only.',
      record: 'Your vote is recorded and counted.',
    },
    signIn: 'Sign in',
    next: 'Next vote',
    runDone: (count) => `You answered all ${count}.`,
    toGround: 'See the full picture',
    previous: 'Previous vote',
    position: (at, of) => `${at} of ${of}`,
    empty: (scope) => `No open votes in ${scope} right now`,
    emptyHelp: 'New votes open every week. Meanwhile, you can vote elsewhere.',
    emptySwitch: (scope) => `Go to ${scope}`,
    emptyArchive: 'See all votes',
    waiting: 'Loading the open votes…',
    voters: (count) => `${count.text} ${agree('en', count, { one: 'voter', other: 'voters' })}`,
    veil: 'Results open once you vote, so they cannot sway your answer.',
    publicChamber: {
      knesset: 'If the public were the Knesset',
      council: 'If the council voted like its residents',
      hundred: 'Out of every 100 voters',
    },
    actualChamber: 'How the Knesset voted',
    legendPublic: 'Public',
    legendChamber: 'Knesset',
    teaserAnswered: 'Voted',
    spotlightLabel: 'Open votes',
    seats: (count) => `${count.text} ${agree('en', count, { one: 'seat', other: 'seats' })}`,
    absent: 'Did not vote',
    cutsTitle: 'Who votes what',
    cutsLabel: 'Split by',
    locationTab: 'Location',
    placesAria: (towns) => `The answers on the map, in the ${towns.text} largest towns`,
    placesNote: 'Bigger circle: more voters. Colour: the town’s majority.',
    withheld: 'Too few votes to show',
    ofVoters: (percent) => `${percent}% of voters`,
    trendTitle: (hours) =>
      `Support over the last ${hours.value === 1 ? 'hour' : `${hours.text} hours`}`,
    trendAria: (first, last) => `Support moved from ${first}% to ${last}%`,
    arrivalsTitle: 'Votes coming in',
    arrivalAge: (age) => `aged ${age}`,
    arrivalVeiled: 'New vote',
    arrivalsSummary: (count) => `${count.text} new votes in the last minute`,
    queueTitle: 'More open votes',
  },
};
