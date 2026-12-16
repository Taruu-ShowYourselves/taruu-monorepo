/**
 * The vote desk's demo (docs/HOME_VOTE_DESK.md §4, §5), on the house's demo
 * terms (`demo-booth.ts`): invented questions, always stamped, never touching
 * the ledger. Knesset questions read like bills and carry how an invented
 * chamber voted; municipal ones sit in real towns, as the booth's do.
 *
 * Everything is a pure function of a tick (`deskTickAt`, shared by every
 * visitor). Each vote is open for a window; its count is the answers the
 * window has drawn by the tick, so a later page never prints fewer, and the
 * count starts again only when the window's close comes round. One invented
 * answer lands per tick, in a vote drawn by its pull; its option follows
 * the vote's drifting lean (`leanAt`), and its age band and town follow the
 * same invented residents the cuts are split by (`groupSharesOf`), so the
 * arrivals and the cuts tell one story.
 */
import {
  CIVIC_TIME_ZONE,
  DEFAULT_BALLOT_OPTIONS,
  KNESSET_SCOPE,
  MUNICIPALITY_GEO,
} from '@sync/shared';
import { AGE_BANDS, type AgeBand } from './breakdown';
import { drawAt, groupSharesOf, leanAt, pickAt, type DemoCuts, type DemoCycle } from './demo-booth';
import type { TallyOption } from './tally';

/** Where a Knesset bill stands; municipal questions have no stage. */
export type DeskStage = 'preliminary' | 'first' | 'committee';

/** One invented desk question. */
export interface DeskDemoVote {
  readonly id: string;
  readonly title: string;
  /** What changes if it passes, in one sentence. */
  readonly brief: string;
  readonly place: string;
  readonly stage?: DeskStage;
  /** Days its window stays open; when it closes, the same question opens again. */
  readonly windowDays: number;
  /** Days left in its window at the table's reference instant (`DESK_REFERENCE`). */
  readonly daysLeft: number;
  /** Its share of the desk's arrivals, relative to the others': how busy a question it is. */
  readonly pull: number;
  /** The council's seats, for a municipal question (invented with the question). */
  readonly councilSeats?: number;
  /** How the invented chamber voted, per option in authoring order. */
  readonly chamberVote?: readonly number[];
  /** Its options in authoring order; their counts come from the clock (`deskOptionsAt`). */
  readonly options: readonly TallyOption[];
  /** The share of answers each option draws at the middle of the drift. */
  readonly lean: readonly number[];
  readonly cuts: DemoCuts;
}

const AT = '2026-12-01T06:00:00.000Z';

/** A vote's options as authored: the house's three, counted from nothing. */
const options = (id: string): TallyOption[] =>
  DEFAULT_BALLOT_OPTIONS.map((label, index) => ({
    id: `${id}-${index}`,
    label,
    votes: 0,
    createdAt: AT,
  }));

/** The invented questions: the Knesset's first, then the towns'. */
export const DEMO_DESK: readonly DeskDemoVote[] = [
  {
    id: 'demo-desk-teachers',
    title: 'הצעת חוק שכר התחלתי של 12,000 ₪ למורים חדשים',
    brief: 'מורה בשנתו הראשונה יקבל לפחות 12,000 ₪ ברוטו, במימון תקציב החינוך.',
    place: KNESSET_SCOPE,
    stage: 'first',
    windowDays: 7,
    daysLeft: 2.4,
    pull: 0.18,
    chamberVote: [61, 40, 9],
    options: options('demo-desk-teachers'),
    lean: [0.74, 0.2, 0.06],
    cuts: { declared: 0.62, tilt: 0.6 },
  },
  {
    id: 'demo-desk-transit',
    title: 'הצעת חוק תחבורה ציבורית בסופי שבוע ברשויות שיבקשו זאת',
    brief: 'כל רשות מקומית תוכל להפעיל קווי אוטובוס בשישי ובשבת לפי החלטת המועצה שלה.',
    place: KNESSET_SCOPE,
    stage: 'preliminary',
    windowDays: 7,
    daysLeft: 0.7,
    pull: 0.18,
    chamberVote: [44, 58, 2],
    options: options('demo-desk-transit'),
    lean: [0.55, 0.42, 0.03],
    cuts: { declared: 0.58, tilt: 1 },
  },
  {
    id: 'demo-desk-workweek',
    title: 'הצעת חוק שבוע עבודה בן ארבעה ימים בשירות הציבורי, כפיילוט לשנתיים',
    brief: 'משרדי הממשלה יעבדו ארבעה ימים ארוכים בשבוע, בלי פגיעה בשכר, ויפרסמו דוח בסוף הפיילוט.',
    place: KNESSET_SCOPE,
    stage: 'preliminary',
    windowDays: 14,
    daysLeft: 5,
    pull: 0.13,
    chamberVote: [52, 47, 6],
    options: options('demo-desk-workweek'),
    lean: [0.58, 0.36, 0.06],
    cuts: { declared: 0.55, tilt: -0.7 },
  },
  {
    id: 'demo-desk-rentals',
    title: 'הצעת חוק דירות להשכרה ארוכת טווח בכל פרויקט התחדשות עירונית',
    brief: 'חמישית מהדירות החדשות בכל פרויקט פינוי-בינוי יוקצו להשכרה לעשר שנים לפחות.',
    place: KNESSET_SCOPE,
    stage: 'committee',
    windowDays: 21,
    daysLeft: 9,
    pull: 0.09,
    chamberVote: [38, 33, 12],
    options: options('demo-desk-rentals'),
    lean: [0.6, 0.31, 0.09],
    cuts: { declared: 0.5, tilt: -0.4 },
  },
  {
    id: 'demo-desk-primaries',
    title: 'הצעת חוק בחירות מקדימות פתוחות לכל המפלגות',
    brief:
      'כל מפלגה שמתמודדת לכנסת תבחר את הרשימה שלה בבחירות מקדימות שכל בעל זכות בחירה יכול להצביע בהן.',
    place: KNESSET_SCOPE,
    stage: 'preliminary',
    windowDays: 21,
    daysLeft: 12,
    pull: 0.09,
    chamberVote: [21, 64, 5],
    options: options('demo-desk-primaries'),
    lean: [0.47, 0.43, 0.1],
    cuts: { declared: 0.52, tilt: 0.3 },
  },
  {
    id: 'demo-desk-daycare',
    title: 'הצעת חוק מעונות יום חינם מגיל שלושה חודשים',
    brief: 'כל מעון מוכר יהיה חינם להורים עובדים, במימון משרד העבודה ובפיקוח משרד החינוך.',
    place: KNESSET_SCOPE,
    stage: 'first',
    windowDays: 14,
    daysLeft: 6,
    pull: 0.14,
    chamberVote: [58, 49, 7],
    options: options('demo-desk-daycare'),
    lean: [0.69, 0.25, 0.06],
    cuts: { declared: 0.6, tilt: 0.4 },
  },
  {
    id: 'demo-desk-pensions',
    title: 'הצעת חוק הצמדת קצבת הזקנה לשכר הממוצע',
    brief: 'קצבת הזקנה תתעדכן מדי שנה לפי השכר הממוצע במשק ולא לפי מדד המחירים.',
    place: KNESSET_SCOPE,
    stage: 'preliminary',
    windowDays: 7,
    daysLeft: 3.5,
    pull: 0.12,
    chamberVote: [63, 41, 8],
    options: options('demo-desk-pensions'),
    lean: [0.81, 0.14, 0.05],
    cuts: { declared: 0.54, tilt: -0.5 },
  },
  {
    id: 'demo-desk-reservists',
    title: 'הצעת חוק הטבות מס למשרתי מילואים פעילים',
    brief: 'משרת מילואים שעשה יותר משלושים ימים בשנה יקבל נקודת זיכוי נוספת במס הכנסה.',
    place: KNESSET_SCOPE,
    stage: 'committee',
    windowDays: 21,
    daysLeft: 11,
    pull: 0.11,
    chamberVote: [88, 19, 4],
    options: options('demo-desk-reservists'),
    lean: [0.77, 0.17, 0.06],
    cuts: { declared: 0.58, tilt: 0.8 },
  },
  {
    id: 'demo-desk-transparency',
    title: 'הצעת חוק פרסום יומני השרים בתוך שבוע',
    brief: 'כל שר יפרסם את יומן הפגישות שלו באתר הממשלה לא יאוחר משבעה ימים אחרי הפגישה.',
    place: KNESSET_SCOPE,
    stage: 'first',
    windowDays: 10,
    daysLeft: 4,
    pull: 0.1,
    chamberVote: [54, 52, 3],
    options: options('demo-desk-transparency'),
    lean: [0.66, 0.28, 0.06],
    cuts: { declared: 0.5, tilt: -0.6 },
  },
  {
    id: 'demo-desk-renewables',
    title: 'הצעת חוק חובת לוחות סולאריים על כל גג ציבורי',
    brief: 'כל מבנה ציבורי חדש או משופץ יותקן עם מערכת סולארית שתכסה לפחות מחצית מצריכת החשמל שלו.',
    place: KNESSET_SCOPE,
    stage: 'preliminary',
    windowDays: 14,
    daysLeft: 9,
    pull: 0.08,
    chamberVote: [47, 45, 11],
    options: options('demo-desk-renewables'),
    lean: [0.62, 0.3, 0.08],
    cuts: { declared: 0.52, tilt: -0.2 },
  },
  {
    id: 'demo-desk-housing-tax',
    title: 'הצעת חוק מס על דירות ריקות מעל שנה',
    brief: 'דירה שעומדת ריקה יותר משנה תחויב בארנונה כפולה, וההכנסות יועברו לדיור ציבורי.',
    place: KNESSET_SCOPE,
    stage: 'preliminary',
    windowDays: 10,
    daysLeft: 1.6,
    pull: 0.09,
    chamberVote: [39, 66, 6],
    options: options('demo-desk-housing-tax'),
    lean: [0.51, 0.42, 0.07],
    cuts: { declared: 0.55, tilt: 0.6 },
  },
  {
    id: 'demo-desk-civics',
    title: 'הצעת חוק שיעור אזרחות מעשי בכל בתי הספר',
    brief: 'כל תלמיד בכיתות ט׳ עד י״ב ישתתף בפרויקט שנתי בוועדה או במועצה של הרשות שלו.',
    place: KNESSET_SCOPE,
    stage: 'committee',
    windowDays: 21,
    daysLeft: 15,
    pull: 0.07,
    chamberVote: [71, 30, 8],
    options: options('demo-desk-civics'),
    lean: [0.7, 0.22, 0.08],
    cuts: { declared: 0.5, tilt: -0.3 },
  },
  {
    id: 'demo-desk-allenby',
    title: 'סגירת רחוב אלנבי לרכב פרטי והפיכתו למדרחוב',
    brief: 'תחבורה ציבורית, אופניים ורכבי חירום בלבד, בין כיכר מגדל שלום לשדרות רוטשילד.',
    place: 'תל אביב-יפו',
    windowDays: 10,
    daysLeft: 3,
    pull: 0.05,
    councilSeats: 31,
    options: options('demo-desk-allenby'),
    lean: [0.63, 0.32, 0.05],
    cuts: { declared: 0.6, tilt: -0.8 },
  },
  {
    id: 'demo-desk-cablecar',
    title: 'רכבל מהעיר התחתית לכרמל במחיר של נסיעה באוטובוס',
    brief: 'העירייה תסבסד את הכרטיס כך שנסיעה ברכבל תעלה כמו נסיעה רגילה בתחבורה ציבורית.',
    place: 'חיפה',
    windowDays: 10,
    daysLeft: 6,
    pull: 0.03,
    councilSeats: 31,
    options: options('demo-desk-cablecar'),
    lean: [0.71, 0.23, 0.06],
    cuts: { declared: 0.55, tilt: -0.3 },
  },
  {
    id: 'demo-desk-kindergartens',
    title: 'גני ילדים עירוניים פתוחים עד 16:00 בכל השכונות',
    brief: 'צהרון עירוני בכל גן, בתעריף מדורג לפי הכנסה, במקום שעת הסיום של 14:00.',
    place: 'ירושלים',
    windowDays: 7,
    daysLeft: 1.2,
    pull: 0.05,
    councilSeats: 31,
    options: options('demo-desk-kindergartens'),
    lean: [0.72, 0.22, 0.06],
    cuts: { declared: 0.57, tilt: 0.5 },
  },
  {
    id: 'demo-desk-bikeway',
    title: 'שביל אופניים רציף מהאוניברסיטה לתחנת הרכבת',
    brief: 'נתיב אופניים מופרד לאורך שדרות רגר, על חשבון נתיב חניה אחד.',
    place: 'באר שבע',
    windowDays: 14,
    daysLeft: 8,
    pull: 0.02,
    councilSeats: 27,
    options: options('demo-desk-bikeway'),
    lean: [0.52, 0.43, 0.05],
    cuts: { declared: 0.5, tilt: -0.9 },
  },
  {
    id: 'demo-desk-seafront',
    title: 'טיילת חוף פתוחה לציבור לאורך כל קו החוף של העיר',
    brief: 'כל בנייה חדשה על החוף תשאיר מעבר ציבורי רציף ברוחב 20 מטר לפחות.',
    place: 'ראשון לציון',
    windowDays: 10,
    daysLeft: 4,
    pull: 0.02,
    councilSeats: 27,
    options: options('demo-desk-seafront'),
    lean: [0.78, 0.17, 0.05],
    cuts: { declared: 0.52, tilt: 0.2 },
  },
  {
    id: 'demo-desk-netanya-cliff',
    title: 'תוכנית חיזוק המצוק לאורך הטיילת הצפונית',
    brief: 'העירייה תממן חיזוק של קילומטר מצוק, וחניון הטיילת ייסגר בזמן העבודות.',
    place: 'נתניה',
    windowDays: 10,
    daysLeft: 5,
    pull: 0.03,
    councilSeats: 29,
    options: options('demo-desk-netanya-cliff'),
    lean: [0.74, 0.2, 0.06],
    cuts: { declared: 0.55, tilt: 0.3 },
  },
  {
    id: 'demo-desk-petah-tikva-night-bus',
    title: 'קו לילה עירוני שעובר בכל השכונות',
    brief: 'קו אוטובוס עירוני שיפעל מחצות עד חמש בבוקר בכל ימות השבוע.',
    place: 'פתח תקווה',
    windowDays: 7,
    daysLeft: 2,
    pull: 0.03,
    councilSeats: 31,
    options: options('demo-desk-petah-tikva-night-bus'),
    lean: [0.68, 0.26, 0.06],
    cuts: { declared: 0.52, tilt: -0.5 },
  },
  {
    id: 'demo-desk-ashdod-port-park',
    title: 'פארק ציבורי במקום מגרש המכולות הישן ליד הנמל',
    brief: 'שטח של שמונים דונם יהפוך לפארק עם מסלול ריצה, מגרשי ספורט ונגישות לים.',
    place: 'אשדוד',
    windowDays: 14,
    daysLeft: 7,
    pull: 0.02,
    councilSeats: 31,
    options: options('demo-desk-ashdod-port-park'),
    lean: [0.79, 0.15, 0.06],
    cuts: { declared: 0.53, tilt: 0.6 },
  },
  {
    id: 'demo-desk-holon-libraries',
    title: 'ספריות עירוניות פתוחות עד חצות בתקופת מבחנים',
    brief: 'שלוש ספריות יפעלו עד חצות בחודשי המבחנים, עם אבטחה ותחבורה הלוך חזור.',
    place: 'חולון',
    windowDays: 7,
    daysLeft: 4.5,
    pull: 0.02,
    councilSeats: 27,
    options: options('demo-desk-holon-libraries'),
    lean: [0.76, 0.18, 0.06],
    cuts: { declared: 0.5, tilt: -0.7 },
  },
  {
    id: 'demo-desk-ramat-gan-trees',
    title: 'הכפלת עצי הרחוב בעשור הקרוב',
    brief: 'העירייה תשתול עשרים אלף עצים במדרכות ותחייב כל פרויקט בנייה בהצללה.',
    place: 'רמת גן',
    windowDays: 14,
    daysLeft: 10,
    pull: 0.02,
    councilSeats: 31,
    options: options('demo-desk-ramat-gan-trees'),
    lean: [0.82, 0.13, 0.05],
    cuts: { declared: 0.51, tilt: -0.4 },
  },
  {
    id: 'demo-desk-kfar-saba-schoolstreets',
    title: 'רחובות בית ספר סגורים לרכב בשעות הפתיחה',
    brief: 'רחובות ליד בתי ספר יסגרו לתנועה חצי שעה לפני ואחרי תחילת הלימודים.',
    place: 'כפר סבא',
    windowDays: 10,
    daysLeft: 6.5,
    pull: 0.02,
    councilSeats: 27,
    options: options('demo-desk-kfar-saba-schoolstreets'),
    lean: [0.6, 0.34, 0.06],
    cuts: { declared: 0.52, tilt: 0.5 },
  },
  {
    id: 'demo-desk-herzliya-marina',
    title: 'דמי כניסה לחוף המרינה לתושבי חוץ בשבתות',
    brief: 'מי שאינו תושב העיר ישלם עשרים שקלים בכניסה לחוף בסופי שבוע בקיץ.',
    place: 'הרצליה',
    windowDays: 10,
    daysLeft: 3,
    pull: 0.02,
    councilSeats: 25,
    options: options('demo-desk-herzliya-marina'),
    lean: [0.41, 0.53, 0.06],
    cuts: { declared: 0.54, tilt: 0.7 },
  },
];

/** The desk's pace: one invented answer per tick, a slow drift, and the trend's sampling. */
export const DEMO_DESK_PACE = {
  tickMs: 420,
  /** Ticks for a lean to swing from one side of its middle and back (~50 minutes). */
  periodTicks: 7200,
  swing: 0.06,
  /** The trend's points, a sixteenth of a swing apart (~3 minutes), so the drift reads as a curve. */
  trendPoints: 32,
  trendStepTicks: 450,
  /** How far one trend point strays from the drift, as a share. */
  trendNoise: 0.025,
} as const;

const DESK_CYCLE: DemoCycle = {
  size: DEMO_DESK.length,
  periodTicks: DEMO_DESK_PACE.periodTicks,
  swing: DEMO_DESK_PACE.swing,
};

const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;
const TICKS_PER_DAY = Math.floor(DAY_MS / DEMO_DESK_PACE.tickMs);

/** The desk's tick at an instant: ticks since the epoch, so every visitor shares one clock. */
export const deskTickAt = (ms: number): number => Math.floor(ms / DEMO_DESK_PACE.tickMs);

/** The instant the table's `daysLeft` read true at. */
export const DESK_REFERENCE = Date.UTC(2026, 11, 15, 8, 0, 0);
const REFERENCE_TICK = deskTickAt(DESK_REFERENCE);

const modulo = (value: number, by: number): number => ((value % by) + by) % by;
const windowTicksOf = (vote: DeskDemoVote): number => Math.round(vote.windowDays * TICKS_PER_DAY);

/**
 * Ticks since the vote's current window opened. Windows follow each other
 * without a gap, so the count and the close are one series: the count rises
 * through the window and starts again exactly when the close comes round.
 */
export function deskElapsedAt(vote: DeskDemoVote, tick: number): number {
  const window = windowTicksOf(vote);
  const atReference = window - Math.round(vote.daysLeft * TICKS_PER_DAY);
  return modulo(atReference + tick - REFERENCE_TICK, window);
}

/** When the vote's current window closes, in ms since the epoch. */
export const deskClosesAt = (vote: DeskDemoVote, tick: number): number =>
  (tick + windowTicksOf(vote) - deskElapsedAt(vote, tick)) * DEMO_DESK_PACE.tickMs;

/** Each vote's share of the arrivals, its pull over all the pulls: busier questions draw more. */
const WEIGHTS: readonly number[] = (() => {
  const all = DEMO_DESK.reduce((sum, vote) => sum + vote.pull, 0);
  return DEMO_DESK.map((vote) => vote.pull / all);
})();

/**
 * A vote's options at a tick: the answers its window has drawn so far, its
 * share of one per tick, split by its middle lean. A pure function of the
 * tick, so a later tick in the same window never prints fewer.
 */
export function deskOptionsAt(vote: DeskDemoVote, tick: number): TallyOption[] {
  const landed = deskElapsedAt(vote, tick) * (WEIGHTS[DEMO_DESK.indexOf(vote)] ?? 0);
  return vote.options.map((option, position) => ({
    ...option,
    votes: Math.round(landed * (vote.lean[position] ?? 0)),
  }));
}

/** The civic day's clock, to count the day's answers from its own midnight. */
const CIVIC_CLOCK = new Intl.DateTimeFormat('en-GB', {
  timeZone: CIVIC_TIME_ZONE,
  hour: 'numeric',
  minute: 'numeric',
  second: 'numeric',
  hourCycle: 'h23',
});

/** Answers landed across the desk since midnight in the civic time zone: one per tick. */
export function deskLandedToday(tick: number): number {
  const ms = tick * DEMO_DESK_PACE.tickMs;
  const parts = CIVIC_CLOCK.formatToParts(ms);
  const part = (type: Intl.DateTimeFormatPartTypes): number =>
    Number(parts.find((item) => item.type === type)?.value ?? 0);
  const seconds = (part('hour') * 60 + part('minute')) * 60 + part('second');
  return Math.floor((seconds * 1000 + modulo(ms, 1000)) / DEMO_DESK_PACE.tickMs);
}

/** The span the trend covers, in whole hours. */
export const deskTrendHours = (): number =>
  Math.max(
    1,
    Math.round(
      (DEMO_DESK_PACE.trendPoints * DEMO_DESK_PACE.trendStepTicks * DEMO_DESK_PACE.tickMs) / HOUR_MS
    )
  );

/** Independent draws for one tick: which vote, which option, which group, which town. */
const SALT = { vote: 0, option: 1, age: 2, town: 3 } as const;
const drawFor = (tick: number, salt: number): number => drawAt(tick * 4 + salt);

/** Where an invented arrival is from: the ballot's own town, or - for the Knesset - a town by its population. */
const TOWNS = MUNICIPALITY_GEO.filter((town) => town.kind === 'town' && (town.population ?? 0) > 0);
const TOWN_SHARES: readonly number[] = (() => {
  const all = TOWNS.reduce((sum, town) => sum + (town.population ?? 0), 0);
  return TOWNS.map((town) => (town.population ?? 0) / all);
})();

export interface DeskArrival {
  readonly tick: number;
  readonly voteId: string;
  readonly optionId: string;
  /** The option's place in authoring order. */
  readonly position: number;
  readonly age: AgeBand['value'];
  readonly town: string;
}

/** The invented answer that lands at `tick`. */
export function deskArrivalAt(tick: number): DeskArrival {
  const index = pickAt(WEIGHTS, drawFor(tick, SALT.vote));
  const vote = DEMO_DESK[index];
  const position = pickAt(leanAt(vote, index, tick, DESK_CYCLE), drawFor(tick, SALT.option));
  const age =
    AGE_BANDS[pickAt(groupSharesOf('age', position, vote.cuts.tilt), drawFor(tick, SALT.age))];
  const town =
    vote.place === KNESSET_SCOPE
      ? (TOWNS[pickAt(TOWN_SHARES, drawFor(tick, SALT.town))]?.name ?? vote.place)
      : vote.place;
  return {
    tick,
    voteId: vote.id,
    optionId: vote.options[position].id,
    position,
    age: age.value,
    town,
  };
}

/**
 * The first option's share of each stretch's new answers, oldest first:
 * the drift sampled on the clock's own grid every `trendStepTicks`, each
 * point straying by a little noise, as a stretch's answers do; last, the
 * stretch still filling. A settled point is a pure function of its grid
 * tick, so it never moves. The filling stretch runs from the point before
 * it to the share it will settle at, as far as it has run, wandering on the
 * way most where it is half full and not at all at either end, so it never
 * jumps, and lands on its settled point when the step comes round.
 */
export function deskTrendOf(vote: DeskDemoVote, tick: number): number[] {
  const index = DEMO_DESK.indexOf(vote);
  const { trendPoints, trendStepTicks, trendNoise } = DEMO_DESK_PACE;
  const shareAt = (at: number): number => {
    const stray = (drawAt(at * 7 + index) - 0.5) * 2 * trendNoise;
    return Math.min(1, Math.max(0, (leanAt(vote, index, at, DESK_CYCLE)[0] ?? 0) + stray));
  };
  const settled = tick - modulo(tick, trendStepTicks);
  const run = deskTrendDriftAt(tick);
  const from = shareAt(settled);
  const toward = shareAt(settled + trendStepTicks);
  const wander = (drawAt(tick * 7 + index) - 0.5) * 2 * trendNoise * 4 * run * (1 - run);
  return [
    ...Array.from({ length: trendPoints - 1 }, (_, step) =>
      shareAt(settled - (trendPoints - 2 - step) * trendStepTicks)
    ),
    Math.min(1, Math.max(0, from + (toward - from) * run + wander)),
  ];
}

/** How far the stretch still filling has run at `tick`, 0-1: the trend slides by it. */
export const deskTrendDriftAt = (tick: number): number =>
  modulo(tick, DEMO_DESK_PACE.trendStepTicks) / DEMO_DESK_PACE.trendStepTicks;

/**
 * How the desk splits a national ballot by place: the largest towns it
 * prints, and how far a town's answer strays from the country's on a bill
 * that divides (scaled by the vote's tilt).
 */
export const DEMO_DESK_PLACES = {
  reach: 24,
  spread: 0.16,
} as const;

/** One town's share of a ballot's answers, per option in authoring order. */
export interface DeskPlace {
  readonly town: string;
  readonly counts: readonly number[];
}

/**
 * A national ballot's answers by town (docs/HOME_VOTE_DESK.md §4): each of
 * the largest towns takes its population's share of the answers, split by
 * the vote's middle lean with the town's own stray - a fixed lean per town,
 * signed and scaled by the vote's tilt, so a town that leans one way on one
 * divisive bill leans the same way on the next. A municipal ballot has no
 * places below its own town: none.
 */
export function deskPlacesOf(vote: DeskDemoVote, counts: readonly number[]): DeskPlace[] {
  if (vote.place !== KNESSET_SCOPE) return [];
  const total = counts.reduce((sum, count) => sum + count, 0);
  return TOWNS.slice(0, DEMO_DESK_PLACES.reach).map((town, index) => {
    const voters = total * (TOWN_SHARES[index] ?? 0);
    const stray = (drawAt(index * 13 + 7) - 0.5) * 2 * DEMO_DESK_PLACES.spread * vote.cuts.tilt;
    const [first = 0, second = 0, ...rest] = vote.lean;
    const leaned = [Math.max(0, first + stray), Math.max(0, second - stray), ...rest];
    const whole = leaned.reduce((sum, share) => sum + share, 0);
    return {
      town: town.name,
      counts: leaned.map((share) => Math.round((voters * share) / (whole || 1))),
    };
  });
}

export const isDemoDeskId = (id: string): boolean => DEMO_DESK.some((vote) => vote.id === id);
