import type { Locale } from '@/lib/i18n';
import type { Horizon } from '@/lib/living-consensus/civic-votes';

/** The civic votes section's words, per locale. Counts arrive formatted. */
export interface CivicVotesCopy {
  readonly kicker: string;
  readonly deck: string;
  readonly ofTotal: (index: string, total: string) => string;
  readonly closes: (left: string) => string;
  readonly answeredNone: string;
  readonly answered: (count: string) => string;
  readonly sourceCounts: (comments: string, reactions: string) => string;
  readonly sourceLink: string;
  readonly counted: (ago: string) => string;
  readonly noSource: string;
  readonly answersFor: (title: string) => string;
  readonly prompt: string;
  readonly answeredYou: (label: string) => string;
  readonly answeredMark: string;
  readonly next: string;
  readonly previous: string;
  readonly queue: string;
  readonly readTopic: string;
  readonly allTowns: string;
  readonly townsLabel: string;
  readonly unavailable: string;
  readonly empty: string;
  readonly opening: string;
  readonly horizons: Record<Horizon, string>;
  readonly more: (count: string) => string;
  readonly there: string;
  readonly commentsUnit: string;
  readonly answersUnit: string;
  readonly here: string;
  readonly concernsTitle: string;
  readonly concernsHint: string;
  readonly searchLabel: string;
  readonly searchPlaceholder: string;
  readonly searchNone: string;
  readonly searchCount: (count: string) => string;
  readonly clearConcerns: string;
  readonly agendaTitle: string;
  readonly agendaDeck: string;
  readonly chapterOpen: (count: string) => string;
  readonly unclassified: string;
  readonly notHeard: string;
  readonly noneHeard: string;
  readonly chapterMore: (count: string) => string;
  readonly recordTitle: string;
  readonly recordDeck: string;
  readonly recordCity: string;
  readonly recordKnesset: string;
  readonly recordSummary: (closed: string, days: string) => string;
  readonly recordEmpty: (days: string) => string;
  readonly closedOn: (date: string) => string;
  readonly closedEmpty: string;
  readonly answeredCount: (count: string) => string;
  readonly toOpen: string;
}

export const CIVIC_VOTES_COPY: Record<Locale, CivicVotesCopy> = {
  he: {
    kicker: 'על השולחן בעירייה',
    deck: 'שאלות שהעירייה צריכה להכריע בהן - ואת התשובה שלך היא עוד לא שמעה.',
    ofTotal: (index, total) => `שאלה ${index} מתוך ${total}`,
    closes: (left) => `נסגר ${left}`,
    answeredNone: 'עוד אף תושב לא ענה כאן. התשובה שלך תהיה הראשונה.',
    answered: (count) => `${count} תושבים ענו כאן`,
    sourceCounts: (comments, reactions) => `${comments} תגובות · ${reactions} סימונים בפוסט המקורי`,
    sourceLink: 'לפוסט המקורי',
    counted: (ago) => `נספר ${ago}`,
    noSource: 'אין מקור ברשת לנושא הזה',
    answersFor: (title) => `תשובות: ${title}`,
    prompt: 'העירייה צריכה להחליט. מה עמדתך?',
    answeredYou: (label) => (label ? `ענית: ${label} · לתוצאות` : 'ענית · לתוצאות'),
    answeredMark: 'ענית',
    next: 'השאלה הבאה',
    previous: 'הקודמת',
    queue: 'השאלות של היום',
    readTopic: 'לכל הפרטים',
    allTowns: 'כל הרשויות',
    townsLabel: 'בחירת רשות',
    unavailable: 'לא הצלחנו לקרוא את הנושאים הפתוחים כרגע. נסו לרענן בעוד רגע.',
    empty: 'אין כרגע נושאים פתוחים ברשות הזו. בחרו רשות אחרת.',
    opening: 'פותח…',
    horizons: { today: 'נסגר היום', week: 'נסגר השבוע', later: 'בהמשך' },
    more: (count) => `ועוד ${count}`,
    there: 'שם - ברשת',
    commentsUnit: 'תגובות',
    answersUnit: 'תשובות',
    here: 'כאן - תשובות',
    concernsTitle: 'מה חשוב לך?',
    concernsHint: 'בחרו נושאים, ונראה רק את מה שנוגע לכם.',
    searchLabel: 'חיפוש נושא',
    searchPlaceholder: 'למשל: חניה, גן ילדים…',
    searchNone: 'לא מצאנו נושא פתוח כזה.',
    searchCount: (count) => `${count} נושאים`,
    clearConcerns: 'הכול',
    agendaTitle: 'סדר היום של התושבים',
    agendaDeck: 'הנושאים שתושבים העלו בקבוצות העיר, סעיף אחר סעיף. כל סעיף פתוח לתשובה שלך.',
    chapterOpen: (count) => `${count} סעיפים פתוחים`,
    unclassified: 'נושאים נוספים',
    notHeard: 'טרם נשמע קול תושבים',
    noneHeard: 'אף סעיף עוד לא קיבל תשובה מתושבים כאן. אפשר להיות הראשונים.',
    chapterMore: (count) => `לכל ${count} הסעיפים בנושא`,
    recordTitle: 'מה הוכרע',
    recordDeck: 'הנושאים שנסגרו לאחרונה - בעירייה ובכנסת - ומה נשאר מהם בפרוטוקול.',
    recordCity: 'בעירייה',
    recordKnesset: 'בכנסת',
    recordSummary: (closed, days) =>
      `מתוך ${closed} נושאים שנסגרו ב-${days} הימים האחרונים - נסגרו בלי אף תשובה.`,
    recordEmpty: (days) => `לא נסגרו נושאים ב-${days} הימים האחרונים.`,
    closedOn: (date) => `נסגר ${date}`,
    closedEmpty: 'נסגר בלי אף תשובה',
    answeredCount: (count) => `${count} ענו`,
    toOpen: 'לשאלות שעוד פתוחות - לפני שגם הן ייסגרו',
  },
  en: {
    kicker: "On the council's table",
    deck: 'Questions your city has to decide - and it has not heard your answer yet.',
    ofTotal: (index, total) => `Question ${index} of ${total}`,
    closes: (left) => `Closes ${left}`,
    answeredNone: 'No resident has answered here yet. Yours would be the first.',
    answered: (count) => `${count} residents answered here`,
    sourceCounts: (comments, reactions) =>
      `${comments} comments · ${reactions} reactions on the source post`,
    sourceLink: 'Source post',
    counted: (ago) => `counted ${ago}`,
    noSource: 'No online source for this topic',
    answersFor: (title) => `Answers: ${title}`,
    prompt: 'The city has to decide. Where do you stand?',
    answeredYou: (label) =>
      label ? `You answered: ${label} · See Results` : 'You Answered · See Results',
    answeredMark: 'answered',
    next: 'Next Question',
    previous: 'Previous',
    queue: "Today's Questions",
    readTopic: 'Full Details',
    allTowns: 'All Authorities',
    townsLabel: 'Choose an authority',
    unavailable: 'The open topics could not be read right now. Refresh in a moment.',
    empty: 'No open topics in this authority right now. Choose another.',
    opening: 'Opening…',
    horizons: { today: 'Closes Today', week: 'Closes This Week', later: 'Later' },
    more: (count) => `and ${count} more`,
    there: 'There - online',
    commentsUnit: 'comments',
    answersUnit: 'answers',
    here: 'Here - answers',
    concernsTitle: 'What Matters to You?',
    concernsHint: 'Pick topics and see only what touches you.',
    searchLabel: 'Search topics',
    searchPlaceholder: 'e.g. parking, kindergarten…',
    searchNone: 'No open topic like that.',
    searchCount: (count) => `${count} topics`,
    clearConcerns: 'All',
    agendaTitle: "The Residents' Agenda",
    agendaDeck:
      'What residents raised in the city groups, item by item. Every item is open for your answer.',
    chapterOpen: (count) => `${count} open items`,
    unclassified: 'Other Topics',
    notHeard: 'No resident heard yet',
    noneHeard: 'No item has an answer from residents here yet. Yours can be the first.',
    chapterMore: (count) => `All ${count} Items on This`,
    recordTitle: 'What Was Decided',
    recordDeck:
      'Topics that closed recently - in the city and in the Knesset - and what is left of them on the record.',
    recordCity: 'In the City',
    recordKnesset: 'In the Knesset',
    recordSummary: (closed, days) =>
      `of ${closed} topics closed in the last ${days} days - closed with no answer at all.`,
    recordEmpty: (days) => `No topic closed in the last ${days} days.`,
    closedOn: (date) => `Closed ${date}`,
    closedEmpty: 'Closed with no answers',
    answeredCount: (count) => `${count} answered`,
    toOpen: 'Open Questions - Before They Close Too',
  },
};
