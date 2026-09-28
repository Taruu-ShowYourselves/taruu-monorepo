import type { Locale } from '../i18n/config';
import { agree, type Count } from '../living-consensus/civic-format';
import type { Horizon } from '../living-consensus/civic-votes';
import type { NoticeWords } from '../living-consensus/notice';

/**
 * The civic votes section's words, per locale. Positions arrive formatted;
 * counts arrive as `Count`, so every counted word agrees with its number.
 */
export interface CivicVotesCopy {
  readonly kicker: string;
  readonly deck: string;
  readonly ofTotal: (index: string, total: string) => string;
  readonly closes: (left: string) => string;
  readonly answeredNone: string;
  readonly answered: (count: Count) => string;
  readonly comments: (count: Count) => string;
  readonly reactions: (count: Count) => string;
  readonly onSource: (facts: string) => string;
  readonly sourceLink: string;
  readonly counted: (ago: string) => string;
  readonly noSource: string;
  readonly answersFor: (title: string) => string;
  readonly prompt: string;
  /** What answering takes, said before the first press (the server's gate: an account and verified residency). */
  readonly promptNote: string;
  /** V1's announcement when the card moves: where in the queue, and which question. */
  readonly movedTo: (position: string, title: string) => string;
  readonly answeredYou: (label: string) => string;
  readonly answeredMark: string;
  readonly next: string;
  readonly previous: string;
  readonly queue: string;
  /** Beside the queue heading once the resident has answered: their progress through it. */
  readonly queueDone: (done: Count, total: Count) => string;
  readonly readTopic: string;
  readonly allTowns: string;
  readonly townsLabel: string;
  readonly unavailable: string;
  readonly empty: string;
  readonly opening: string;
  /** Over the day's first question: how an answer is given, and that passing is fine. */
  readonly teach: string;
  /** How many questions the town has open now, agreeing with the count. */
  readonly openNow: (count: Count) => string;
  /** The town has no open question; what was decided follows. */
  readonly noneOpen: (town: string) => string;
  readonly horizons: Record<Horizon, string>;
  readonly more: (count: string) => string;
  readonly there: string;
  readonly commentsUnit: (count: Count) => string;
  readonly answersUnit: (count: Count) => string;
  readonly here: string;
  readonly concernsTitle: string;
  readonly concernsHint: string;
  readonly searchLabel: string;
  readonly searchPlaceholder: string;
  readonly searchNone: string;
  readonly searchCount: (count: Count) => string;
  readonly clearConcerns: string;
  readonly agendaTitle: string;
  readonly agendaDeck: string;
  readonly chapterOpen: (count: Count) => string;
  readonly unclassified: string;
  readonly notHeard: string;
  readonly noneHeard: string;
  readonly chapterMore: (count: Count) => string;
  readonly recordTitle: string;
  readonly recordDeck: string;
  readonly recordCity: string;
  readonly recordKnesset: string;
  /** Follows the unanswered figure: agrees with it and with the closed count. */
  readonly recordSummary: (unanswered: Count, closed: Count, days: Count) => string;
  readonly recordEmpty: (days: Count) => string;
  readonly closedOn: (date: string) => string;
  readonly closedEmpty: string;
  readonly answeredCount: (count: Count) => string;
  readonly toOpen: string;
  readonly duelPrompt: string;
  readonly duelDeck: string;
  /** The pick button; the topic's title follows it for screen readers. */
  readonly duelPick: string;
  readonly duelOr: string;
  readonly duelNeither: string;
  readonly duelLeft: (count: Count) => string;
  readonly duelLast: string;
  readonly duelLastInPass: string;
  readonly duelSkip: string;
  readonly duelDone: string;
  readonly duelAllAnswered: string;
  readonly duelAgain: string;
  readonly sinceTitle: string;
  /** The window, as the resident's own last visit: "since your last visit, 3 days ago". */
  readonly sinceVisit: (ago: string) => string;
  /** The last visit is older than the record reaches. */
  readonly sinceClamped: (days: Count) => string;
  /** No last visit known. */
  readonly sinceFirst: (days: Count) => string;
  /** The words under each figure; each agrees with its figure. */
  readonly sinceOpened: (count: Count) => string;
  /** Says once how many of the closed got no answer at all, when any did. */
  readonly sinceClosed: (count: Count, unanswered: Count) => string;
  readonly sinceStillOpen: (count: Count) => string;
  readonly sinceFresh: string;
  readonly sinceClosures: string;
  readonly openedAgo: (ago: string) => string;
  readonly sinceQuiet: (open: Count) => string;
  readonly toQueue: string;
  readonly toRecord: string;
  readonly unavailableClosed: string;
  readonly noticeTitle: string;
  readonly noticeDeck: string;
  /** A notice's heading line: whom it is addressed to. */
  readonly noticeTo: (town: string) => string;
  /** Above the answers: what a tab does. */
  readonly noticeHow: string;
  readonly noticeAsk: string;
  readonly noticeForward: string;
  readonly noticeWhatsapp: string;
  readonly noticeCopy: string;
  readonly noticeCopied: string;
  readonly noticeCopyFailed: string;
  readonly noticeLink: string;
  /** A question that closed while on screen is not passed on. */
  readonly noticeClosed: string;
  /** V1's path: what happens with an answer, asked as the resident would. */
  readonly pathAsk: string;
  readonly pathRaised: string;
  readonly pathOpen: string;
  readonly pathAnswered: string;
  readonly pathCloses: (at: string) => string;
  readonly pathPublic: string;
  /** What a forwarded notice says, beside the question and its link. */
  readonly noticeWords: NoticeWords;
}

/** "In the last 30 days", agreeing with the count - the record's window. */
const lastDays: Record<Locale, (days: Count) => string> = {
  he: (days) =>
    agree('he', days, {
      one: 'ביום האחרון',
      two: 'ביומיים האחרונים',
      other: `ב-${days.text} הימים האחרונים`,
    }),
  en: (days) =>
    agree('en', days, { one: 'in the last day', other: `in the last ${days.text} days` }),
};

export const CIVIC_VOTES_COPY: Record<Locale, CivicVotesCopy> = {
  he: {
    kicker: 'על השולחן בעיר',
    deck: 'שאלות שתושבי העיר העלו - והתשובה שלך עוד לא נשמעה.',
    ofTotal: (index, total) => `שאלה ${index} מתוך ${total}`,
    closes: (left) => `נסגר ${left}`,
    answeredNone: 'עוד אף תושב לא ענה כאן. התשובה שלך תהיה הראשונה.',
    answered: (count) =>
      agree('he', count, { one: 'תושב אחד ענה כאן', other: `${count.text} תושבים ענו כאן` }),
    comments: (count) => agree('he', count, { one: 'תגובה אחת', other: `${count.text} תגובות` }),
    reactions: (count) => agree('he', count, { one: 'סימון אחד', other: `${count.text} סימונים` }),
    onSource: (facts) => `${facts} בפוסט המקורי`,
    sourceLink: 'לפוסט המקורי',
    counted: (ago) => `נספר ${ago}`,
    noSource: 'אין מקור ברשת לנושא הזה',
    answersFor: (title) => `תשובות: ${title}`,
    prompt: 'תושבים העלו את זה. מה עמדתך?',
    promptNote: 'כדי שהתשובה תיספר: כניסה לחשבון ואימות תושבוּת חד-פעמי.',
    movedTo: (position, title) => `${position}: ${title}`,
    answeredYou: (label) => (label ? `ענית: ${label} · לתוצאות` : 'ענית · לתוצאות'),
    answeredMark: 'ענית',
    next: 'השאלה הבאה',
    previous: 'הקודמת',
    queue: 'השאלות של היום',
    queueDone: (done, total) =>
      agree('he', done, {
        one: `ענית על אחת מתוך ${total.text}`,
        other: `ענית על ${done.text} מתוך ${total.text}`,
      }),
    readTopic: 'לכל הפרטים',
    allTowns: 'כל הרשויות',
    townsLabel: 'בחירת רשות',
    unavailable: 'לא הצלחנו לקרוא את הנושאים הפתוחים כרגע. נסו לרענן בעוד רגע.',
    empty: 'אין כרגע נושאים פתוחים ברשות הזו. בחרו רשות אחרת.',
    opening: 'פותח…',
    teach: 'לחצו על צורה כדי לענות · לא נוגע לכם? גללו הלאה',
    openNow: (count) =>
      agree('he', count, {
        one: 'שאלה אחת פתוחה עכשיו. גללו כדי להתחיל.',
        other: `${count.text} שאלות פתוחות עכשיו. גללו כדי להתחיל.`,
      }),
    noneOpen: (town) => `אין כרגע שאלות פתוחות ב${town}. מה שהוכרע - בהמשך.`,
    horizons: { today: 'נסגר היום', week: 'נסגר השבוע', later: 'בהמשך' },
    more: (count) => `ועוד ${count}`,
    there: 'שם - ברשת',
    commentsUnit: (count) => agree('he', count, { one: 'תגובה', other: 'תגובות' }),
    answersUnit: (count) => agree('he', count, { one: 'תשובה', other: 'תשובות' }),
    here: 'כאן - אצלנו',
    concernsTitle: 'מה חשוב לך?',
    concernsHint: 'בחרו נושאים, ונראה רק את מה שנוגע לכם.',
    searchLabel: 'חיפוש נושא',
    searchPlaceholder: 'למשל: חניה, גן ילדים…',
    searchNone: 'לא מצאנו נושא פתוח כזה.',
    searchCount: (count) => agree('he', count, { one: 'נושא אחד', other: `${count.text} נושאים` }),
    clearConcerns: 'הכול',
    agendaTitle: 'סדר היום של התושבים',
    agendaDeck: 'הנושאים שתושבים העלו בקבוצות העיר, סעיף אחר סעיף. כל סעיף פתוח לתשובה שלך.',
    chapterOpen: (count) =>
      agree('he', count, { one: 'סעיף פתוח אחד', other: `${count.text} סעיפים פתוחים` }),
    unclassified: 'נושאים נוספים',
    notHeard: 'טרם נשמע קול תושבים',
    noneHeard: 'אף סעיף עוד לא קיבל תשובה מתושבים כאן. אפשר להיות הראשונים.',
    chapterMore: (count) => `לכל ${count.text} הסעיפים בנושא`,
    recordTitle: 'מה הוכרע',
    recordDeck: 'הנושאים שנסגרו לאחרונה - בעיר ובכנסת - ומה נשאר מהם בפרוטוקול.',
    recordCity: 'בעיר',
    recordKnesset: 'בכנסת',
    recordSummary: (unanswered, closed, days) =>
      [
        agree('he', closed, {
          one: 'מתוך נושא אחד שנסגר',
          other: `מתוך ${closed.text} נושאים שנסגרו`,
        }),
        `${lastDays.he(days)} -`,
        agree('he', unanswered, { one: 'נסגר בלי אף תשובה.', other: 'נסגרו בלי אף תשובה.' }),
      ].join(' '),
    recordEmpty: (days) => `לא נסגרו נושאים ${lastDays.he(days)}.`,
    closedOn: (date) => `נסגר ${date}`,
    closedEmpty: 'נסגר בלי אף תשובה',
    answeredCount: (count) =>
      agree('he', count, { one: 'תושב אחד ענה', other: `${count.text} ענו` }),
    toOpen: 'לשאלות שעוד פתוחות - לפני שגם הן ייסגרו',
    duelPrompt: 'מה נוגע לך יותר?',
    duelDeck: 'שתי שאלות שתושבי העיר העלו. בחרו אחת - ונפתח אותה לתשובה שלכם.',
    duelPick: 'זו נוגעת לי',
    duelOr: 'או',
    duelNeither: 'אף אחת - הבאות',
    duelLeft: (count) =>
      agree('he', count, { one: 'נשארה שאלה אחת להיום', other: `עוד ${count.text} שאלות להיום` }),
    duelLast: 'נשארה שאלה אחת. מה עמדתך?',
    duelLastInPass: 'שאלה אחרונה בסבב הזה. מה עמדתך?',
    duelSkip: 'דלג',
    duelDone: 'עברת על כל השאלות של היום.',
    duelAllAnswered: 'ענית על כל השאלות של היום.',
    duelAgain: 'לעבור עליהן שוב',
    sinceTitle: 'מאז שביקרת',
    sinceVisit: (ago) => `מאז הביקור הקודם שלך, ${ago}:`,
    sinceClamped: (days) => `עבר זמן מאז הביקור הקודם. הנה מה שקרה ${lastDays.he(days)}:`,
    sinceFirst: (days) => `מה קרה בעיר ${lastDays.he(days)}:`,
    sinceOpened: (count) =>
      agree('he', count, { one: 'שאלה חדשה נפתחה', other: 'שאלות חדשות נפתחו' }),
    sinceClosed: (count, unanswered) => {
      const closed = agree('he', count, { one: 'נסגרה', other: 'נסגרו' });
      if (unanswered.value === 0) return closed;
      if (unanswered.value === count.value) {
        return agree('he', count, {
          one: 'נסגרה בלי אף תשובה',
          two: 'נסגרו, שתיהן בלי אף תשובה',
          other: 'נסגרו, כולן בלי אף תשובה',
        });
      }
      const of = agree('he', unanswered, { one: 'אחת מהן', other: `${unanswered.text} מהן` });
      return `${closed}, ${of} בלי אף תשובה`;
    },
    sinceStillOpen: (count) => agree('he', count, { one: 'עדיין פתוחה', other: 'עדיין פתוחות' }),
    sinceFresh: 'נפתחו לאחרונה',
    sinceClosures: 'נסגרו לאחרונה',
    openedAgo: (ago) => `נפתחה ${ago}`,
    sinceQuiet: (open) =>
      agree('he', open, {
        one: 'אין חדש מאז. שאלה אחת עדיין מחכה לתשובה שלך.',
        other: `אין חדש מאז. ${open.text} שאלות עדיין מחכות לתשובה שלך.`,
      }),
    toQueue: 'לשאלות של היום',
    toRecord: 'למה שהוכרע',
    unavailableClosed: 'לא הצלחנו לקרוא מה נסגר מאז. נסו לרענן בעוד רגע.',
    noticeTitle: 'לוח המודעות',
    noticeDeck:
      'השאלות של היום, תלויות כמו בלובי. ענו על מה שנוגע לכם - והעבירו הלאה את מה שנוגע לשכנים.',
    noticeTo: (town) => `לתושבי ${town}`,
    noticeHow: 'מה דעתך? בחרו תשובה להמשך ולאישור.',
    noticeAsk: 'מכירים שכנים שהנושא נוגע להם?',
    noticeForward: 'העבירו לשכנים',
    noticeWhatsapp: 'פתיחה ב־WhatsApp',
    noticeCopy: 'העתקת קישור',
    noticeCopied: 'הקישור הועתק.',
    noticeCopyFailed: 'לא הצלחנו להעתיק. הקישור כאן - סמנו והעתיקו:',
    noticeLink: 'קישור לנושא',
    noticeClosed: 'השאלה הזו כבר נסגרה.',
    pathAsk: 'מה קורה עם התשובה שלי?',
    pathRaised: 'תושבים העלו את השאלה',
    pathOpen: 'פתוחה לתשובות - עכשיו',
    pathAnswered: 'התשובה שלך נקלטה',
    pathCloses: (at) => `נסגרת ב־${at}`,
    pathPublic: 'אחרי הסגירה התוצאה גלויה לכולם, בעמוד השאלה',
    noticeWords: {
      byline: (town) => `שאלה לתושבי ${town} · תַּרְאוּ`,
      closes: (left, at) => `נסגרת ${left} (${at})`,
      invite: 'מה דעתכם? עונים כאן:',
    },
  },
  en: {
    kicker: "On the town's table",
    deck: "Questions your town's residents raised - and your answer has not been heard yet.",
    ofTotal: (index, total) => `Question ${index} of ${total}`,
    closes: (left) => `Closes ${left}`,
    answeredNone: 'No resident has answered here yet. Yours would be the first.',
    answered: (count) =>
      agree('en', count, {
        one: 'One resident answered here',
        other: `${count.text} residents answered here`,
      }),
    comments: (count) =>
      agree('en', count, { one: `${count.text} comment`, other: `${count.text} comments` }),
    reactions: (count) =>
      agree('en', count, { one: `${count.text} reaction`, other: `${count.text} reactions` }),
    onSource: (facts) => `${facts} on the source post`,
    sourceLink: 'Source post',
    counted: (ago) => `counted ${ago}`,
    noSource: 'No online source for this topic',
    answersFor: (title) => `Answers: ${title}`,
    prompt: 'Residents raised this. Where do you stand?',
    promptNote: 'For an answer to count: a sign-in and a one-time residency check.',
    movedTo: (position, title) => `${position}: ${title}`,
    answeredYou: (label) =>
      label ? `You answered: ${label} · See Results` : 'You Answered · See Results',
    answeredMark: 'answered',
    next: 'Next Question',
    previous: 'Previous',
    queue: "Today's Questions",
    queueDone: (done, total) => `You answered ${done.text} of ${total.text}`,
    readTopic: 'Full Details',
    allTowns: 'All Authorities',
    townsLabel: 'Choose an authority',
    unavailable: 'The open topics could not be read right now. Refresh in a moment.',
    empty: 'No open topics in this authority right now. Choose another.',
    opening: 'Opening…',
    teach: 'Tap a shape to answer · Not your concern? Scroll on',
    openNow: (count) =>
      agree('en', count, {
        one: 'One question is open now. Scroll to start.',
        other: `${count.text} questions are open now. Scroll to start.`,
      }),
    noneOpen: (town) => `${town} has no open question right now. What was decided follows.`,
    horizons: { today: 'Closes Today', week: 'Closes This Week', later: 'Later' },
    more: (count) => `and ${count} more`,
    there: 'There - online',
    commentsUnit: (count) => agree('en', count, { one: 'comment', other: 'comments' }),
    answersUnit: (count) => agree('en', count, { one: 'answer', other: 'answers' }),
    here: 'Here - on this site',
    concernsTitle: 'What Matters to You?',
    concernsHint: 'Pick topics and see only what touches you.',
    searchLabel: 'Search topics',
    searchPlaceholder: 'e.g. parking, kindergarten…',
    searchNone: 'No open topic like that.',
    searchCount: (count) =>
      agree('en', count, { one: `${count.text} topic`, other: `${count.text} topics` }),
    clearConcerns: 'All',
    agendaTitle: "The Residents' Agenda",
    agendaDeck:
      'What residents raised in the city groups, item by item. Every item is open for your answer.',
    chapterOpen: (count) =>
      agree('en', count, { one: `${count.text} open item`, other: `${count.text} open items` }),
    unclassified: 'Other Topics',
    notHeard: 'No resident heard yet',
    noneHeard: 'No item has an answer from residents here yet. Yours can be the first.',
    chapterMore: (count) => `All ${count.text} Items on This`,
    recordTitle: 'What Was Decided',
    recordDeck:
      'Topics that closed recently - in the city and in the Knesset - and what is left of them on the record.',
    recordCity: 'In the City',
    recordKnesset: 'In the Knesset',
    recordSummary: (_unanswered, closed, days) =>
      [
        agree('en', closed, { one: `of ${closed.text} topic`, other: `of ${closed.text} topics` }),
        `closed ${lastDays.en(days)} - closed with no answer at all.`,
      ].join(' '),
    recordEmpty: (days) => `No topic closed ${lastDays.en(days)}.`,
    closedOn: (date) => `Closed ${date}`,
    closedEmpty: 'Closed with no answers',
    answeredCount: (count) => `${count.text} answered`,
    toOpen: 'Open Questions - Before They Close Too',
    duelPrompt: 'Which Touches You More?',
    duelDeck: 'Two questions your neighbours raised. Pick one and we will open it for your answer.',
    duelPick: 'This One',
    duelOr: 'or',
    duelNeither: 'Neither - Next Two',
    duelLeft: (count) =>
      agree('en', count, {
        one: '1 question left today',
        other: `${count.text} questions left today`,
      }),
    duelLast: 'One question left. Where do you stand?',
    duelLastInPass: 'The last question this pass. Where do you stand?',
    duelSkip: 'Skip',
    duelDone: "You have been through all of today's questions.",
    duelAllAnswered: "You have answered all of today's questions.",
    duelAgain: 'Go Through Them Again',
    sinceTitle: 'Since You Were Here',
    sinceVisit: (ago) => `Since your last visit, ${ago}:`,
    sinceClamped: (days) => `It has been a while. Here is what happened ${lastDays.en(days)}:`,
    sinceFirst: (days) => `What happened in town ${lastDays.en(days)}:`,
    sinceOpened: (count) =>
      agree('en', count, { one: 'new question opened', other: 'new questions opened' }),
    sinceClosed: (count, unanswered) =>
      unanswered.value === 0
        ? 'closed'
        : unanswered.value === count.value
          ? agree('en', count, {
              one: 'closed with no answers',
              other: 'closed, all with no answers',
            })
          : `closed, ${unanswered.text} with no answers`,
    sinceStillOpen: () => 'still open',
    sinceFresh: 'Just Opened',
    sinceClosures: 'Just Closed',
    openedAgo: (ago) => `Opened ${ago}`,
    sinceQuiet: (open) =>
      agree('en', open, {
        one: 'Nothing new since. One question is still waiting for your answer.',
        other: `Nothing new since. ${open.text} questions are still waiting for your answer.`,
      }),
    toQueue: "Today's Questions",
    toRecord: 'What Was Decided',
    unavailableClosed: 'What closed since could not be read right now. Refresh in a moment.',
    noticeTitle: 'The Noticeboard',
    noticeDeck:
      "Today's questions, pinned up as in the lobby. Answer what touches you - and pass on what touches your neighbours.",
    noticeTo: (town) => `To the residents of ${town}`,
    noticeHow: 'What do you think? Pick an answer to continue and confirm.',
    noticeAsk: 'Know neighbours this touches?',
    noticeForward: 'Pass It to the Neighbours',
    noticeWhatsapp: 'Open in WhatsApp',
    noticeCopy: 'Copy Link',
    noticeCopied: 'Link copied.',
    noticeCopyFailed: 'The link could not be copied. Here it is - select and copy:',
    noticeLink: 'Link to the topic',
    noticeClosed: 'This question has already closed.',
    pathAsk: 'What happens with my answer?',
    pathRaised: 'Residents raised the question',
    pathOpen: 'Open for answers - now',
    pathAnswered: 'Your answer is in',
    pathCloses: (at) => `Closes ${at}`,
    pathPublic: "Once it closes, the result is public to everyone on the question's page",
    noticeWords: {
      byline: (town) => `A question for the residents of ${town} · Taruu`,
      closes: (left, at) => `Closes ${left} (${at})`,
      invite: 'What do you think? Answer here:',
    },
  },
};
