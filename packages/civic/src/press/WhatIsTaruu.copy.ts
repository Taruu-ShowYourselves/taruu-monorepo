/**
 * The case for the mechanism (/what-is-taruu, and the investor edition):
 * the three branches and the diagnosis, the reminder, the declaration, the
 * pillars, the participation booth and the launch dispatch.
 */

import type { Locale } from '../i18n/config';
import type { LaunchWords } from '../launch';

export interface LedeRun {
  readonly text: string;
  readonly tone?: 'mark' | 'strong';
}

export interface WhatIsTaruuCopy {
  editionLine: string;
  editionEcho: string;
  headline: string;
  authoritiesLabel: string;
  authorities: { number: string; title: string; role: string }[];
  lede: readonly LedeRun[];
  mechanismLabel: string;
  mechanism: { number: string; title: string; body: string }[];
}

export const CASE_COPY: Record<Locale, WhatIsTaruuCopy> = {
  he: {
    editionLine: 'למה תַּרְאוּ? · מנגנון אזרחי מסייע החלטה',
    editionEcho: 'PUBLIC BALANCE / CIVIC DECISION SUPPORT',
    headline: 'שלוש רשויות מאזנות אחת את השנייה.',
    authoritiesLabel: 'שלוש רשויות השלטון',
    authorities: [
      { number: '01', title: 'הכנסת', role: 'מחוקקת ומפקחת.' },
      { number: '02', title: 'הממשלה', role: 'מבצעת.' },
      { number: '03', title: 'בתי המשפט', role: 'מפרשים את הדין ומכריעים בסכסוכים.' },
    ],
    lede: [
      { text: 'תהליכי הרשויות ' },
      { text: 'ארוכים, איטיים, בזבזניים ומסורבלים', tone: 'mark' },
      { text: '. מפלגות פרלמנטריות מכניסות ' },
      { text: 'שיקולים מנותקי אזרח', tone: 'strong' },
      { text: ' לתמונה, שמבלבלים ומסבכים את העשייה הפוליטית והציבורית. בשנים האחרונות אנו רואים כיצד ממשלות, רשויות ומועצות מקומיות מנצלות תהליך זה לרעה, כמדיניות של ' },
      { text: 'סחבת והסחת דעת', tone: 'mark' },
      { text: '.' },
    ],
    mechanismLabel: 'כך עובד מנגנון תראו',
    mechanism: [
      { number: '01', title: 'מגבשים', body: 'את הנושאים הדורשים הכרעה ציבורית.' },
      { number: '02', title: 'מאמתים', body: 'כל קול שייך לאדם אמיתי אחד.' },
      { number: '03', title: 'מכריעים', body: 'עמדה אזרחית גלויה שאי אפשר להסיט הצדה.' },
    ],
  },
  en: {
    editionLine: 'Why Taruu? · A civic decision-support mechanism',
    editionEcho: 'איזון ציבורי / מנגנון אזרחי מסייע החלטה',
    headline: 'Three branches balance one another.',
    authoritiesLabel: 'The three branches of government',
    authorities: [
      { number: '01', title: 'The Knesset', role: 'Legislates and oversees.' },
      { number: '02', title: 'The Government', role: 'Executes.' },
      { number: '03', title: 'The Courts', role: 'Interpret the law and settle disputes.' },
    ],
    lede: [
      { text: 'The branches’ processes are ' },
      { text: 'long, slow, wasteful, and cumbersome', tone: 'mark' },
      { text: '. Parliamentary parties add ' },
      { text: 'considerations detached from the citizen', tone: 'strong' },
      { text: ', muddying and complicating political and public action. In recent years we have watched governments, authorities, and local councils abuse that process as a policy of ' },
      { text: 'delay and distraction', tone: 'mark' },
      { text: '.' },
    ],
    mechanismLabel: 'How the Taruu mechanism works',
    mechanism: [
      { number: '01', title: 'We frame', body: 'the issues that demand a public decision.' },
      { number: '02', title: 'We verify', body: 'every vote belongs to one real person.' },
      { number: '03', title: 'We decide', body: 'an open civic position that cannot be pushed aside.' },
    ],
  },
};

export interface CivicReminderCopy {
  headline: string;
  headlineStrong: string;
  cta: string;
  arrow: string;
}

export const REMINDER_COPY: Record<Locale, CivicReminderCopy> = {
  he: {
    headline: 'אנו כאן כדי להזכיר לממשלה, לרשויות המקומיות ולמועצות האזוריות כי',
    headlineStrong: 'הן עובדות עבור הציבור.',
    cta: 'אני אזרח ורוצה להשתתף',
    arrow: '←',
  },
  en: {
    headline: 'We are here to remind the government, the municipalities, and the regional councils that',
    headlineStrong: 'they work for the public.',
    cta: 'Sign the charter',
    arrow: '→',
  },
};

export interface CivicMandateCopy {
  editionLine: string;
  editionEcho: string;
  label: string;
  lead: string;
  strong1: string;
  mid: string;
  strong2: string;
  tail: string;
  strong3: string;
  footnote: string;
  cta: string;
  arrow: string;
}

export const DECLARATION_COPY: Record<Locale, CivicMandateCopy> = {
  he: {
    editionLine: 'הצו האזרחי · מנגנון מסייע החלטה',
    editionEcho: 'THE CIVIC MANDATE / DECISION SUPPORT',
    label: 'הצהרה',
    lead: 'ועל כן, כ',
    strong1: 'מנגנון שיעזור לכנסת ולרשויות להחליט',
    mid: ', ניצוק את קולנו לגיבוש',
    strong2: 'ריבון אזרחי',
    tail: '. את רצונו אנו מצפים מן הממשלה והרשויות',
    strong3: 'לבצע ללא כל הסתייגות.',
    footnote: 'לא המלצה. לא משאל. עמדה אזרחית מאומתת שאי אפשר להסיט הצדה.',
    cta: 'אני אזרח ורוצה להשתתף',
    arrow: '←',
  },
  en: {
    editionLine: 'The civic mandate · decision support',
    editionEcho: 'הצו האזרחי / מנגנון מסייע החלטה',
    label: 'Declaration',
    lead: 'And so, as ',
    strong1: 'a mechanism that helps the Knesset and the authorities decide',
    mid: ', we pour our voice into forming a',
    strong2: 'civic sovereign',
    tail: '. Its will we expect the government and the authorities',
    strong3: 'to carry out without reservation.',
    footnote: 'Not a recommendation. Not a poll. A verified civic position that cannot be pushed aside.',
    cta: 'I am a citizen and I want to take part',
    arrow: '→',
  },
};

export interface Pillar {
  no: string;
  kicker: string;
  body: string;
  glyph: 'measure' | 'verify' | 'broadcast';
}

export interface PillarsCopy {
  kicker: string;
  headline: string;
  headlineRed: string;
  pillars: readonly Pillar[];
}

export const PILLARS_COPY: Record<Locale, PillarsCopy> = {
  he: {
    kicker: 'המנגנון · בשלוש מילים',
    headline: 'שלושה דברים שהופכים דעה',
    headlineRed: 'לכוח.',
    pillars: [
      {
        no: '01',
        kicker: 'מודדים',
        body: 'כמה באמת תומכים, כמה מתנגדים. לא תחושת בטן ולא מי שצועק חזק: מספר מדויק.',
        glyph: 'measure',
      },
      {
        no: '02',
        kicker: 'מאמתים',
        body: 'כל קול הוא תושב מאומת אחד: זהות, ומקום שנבדק פעם אחת ב-GPS. קול אחד לתושב בכל הצבעה.',
        glyph: 'verify',
      },
      {
        no: '03',
        kicker: 'מנגישים',
        body: 'התמונה המלאה פתוחה לכולם, לתושבים ולמועצה כאחד. בלי חדרים סגורים.',
        glyph: 'broadcast',
      },
    ],
  },
  en: {
    kicker: 'THE MECHANISM · IN THREE WORDS',
    headline: 'Three things that turn an opinion',
    headlineRed: 'into power.',
    pillars: [
      {
        no: '01',
        kicker: 'Measure',
        body: 'How many are truly in favor, how many are against. Not a gut feeling and not whoever shouts loudest: a precise number.',
        glyph: 'measure',
      },
      {
        no: '02',
        kicker: 'Verify',
        body: 'Every vote is one verified resident: identity, and a place checked once by GPS. One ballot per resident per vote.',
        glyph: 'verify',
      },
      {
        no: '03',
        kicker: 'Publish',
        body: 'The full picture is open to everyone, residents and council alike. No closed rooms.',
        glyph: 'broadcast',
      },
    ],
  },
};

export interface ConsensusBar {
  label: string;
  pct: number;
}

export interface ParticipateCopy {
  kicker: string;
  headline: string;
  headlineRed: string;
  standfirst: string;
  fig1Title: string;
  fig1Note: string;
  fig2Title: string;
  voteBtn: string;
  joinBtn: string;
  readMoreBtn: string;
  fig2Note: string;
  fig3Title: string;
  bars: readonly ConsensusBar[];
  fig3Note: string;
  fig4Title: string;
  inputLabel: string;
  placeholder: string;
  submitBtn: string;
  fig4Note: string;
  arrow: string;
}

export const PARTICIPATE_COPY: Record<Locale, ParticipateCopy> = {
  he: {
    kicker: 'השליטה בידיים שלכם · PARTICIPATE',
    headline: 'ככה משתתפים:',
    headlineRed: 'בתוך העמוד.',
    standfirst:
      'כל כלי ההשתתפות גלויים על השולחן. בלי תפריטים נסתרים ובלי טפסים אינסופיים. רואים בדיוק איך הקול נמדד, מאומת ונספר.',
    fig1Title: 'תא הקלפי',
    fig1Note: 'FIG. 1 · תא הקלפי. בחרו עמדה, ראו את הספירה בזמן אמת.',
    fig2Title: 'כפתורי פעולה',
    voteBtn: 'הצביעו',
    joinBtn: 'הצטרפו',
    readMoreBtn: 'קראו עוד',
    fig2Note: 'FIG. 2 · משטחי פעולה.',
    fig3Title: 'מד תמיכה',
    bars: [
      { label: 'בעד', pct: 72 },
      { label: 'נגד', pct: 19 },
      { label: 'נמנע', pct: 9 },
    ],
    fig3Note: 'FIG. 3 · מד קונצנזוס.',
    fig4Title: 'הצעת נושא',
    inputLabel: 'הציעו נושא להצבעה',
    placeholder: 'מה מטריד אתכם ברחוב?',
    submitBtn: 'שלחו',
    fig4Note: 'FIG. 4 · טור הקוראים.',
    arrow: '←',
  },
  en: {
    kicker: 'CONTROL IN YOUR HANDS · PARTICIPATE',
    headline: 'This is how you participate:',
    headlineRed: 'inside the page.',
    standfirst:
      'Every participation tool is out on the table. No hidden menus and no endless forms. You see exactly how a vote is measured, verified, and counted.',
    fig1Title: 'The voting booth',
    fig1Note: 'FIG. 1 · The voting booth. Pick a position, watch the count in real time.',
    fig2Title: 'Action buttons',
    voteBtn: 'Vote',
    joinBtn: 'Join',
    readMoreBtn: 'Read more',
    fig2Note: 'FIG. 2 · Action surfaces.',
    fig3Title: 'Support meter',
    bars: [
      { label: 'For', pct: 72 },
      { label: 'Against', pct: 19 },
      { label: 'Abstain', pct: 9 },
    ],
    fig3Note: 'FIG. 3 · Consensus meter.',
    fig4Title: 'Propose a topic',
    inputLabel: 'Propose a topic for a vote',
    placeholder: 'What bothers you on your street?',
    submitBtn: 'Submit',
    fig4Note: "FIG. 4 · The readers' column.",
    arrow: '→',
  },
};

export interface PilotDispatchCopy {
  kicker: string;
  datelinePlace: string;
  headlineLine1: string;
  headlineLine2: string;
  headlineRed: string;
  body: string;
  cta: string;
  emailLink: string;
  factLabel: string;
  fact1: string;
  fact2: string;
  proofNumber: string;
  proofMeta: string;
  quoteLine1: string;
  quoteLine2: string;
  arrow: string;
}

export const DISPATCH_COPY: Record<Locale, LaunchWords<PilotDispatchCopy>> = {
  he: {
    kicker: 'מברק מהשטח · DISPATCH',
    datelinePlace: 'כל הארץ',
    headlineLine1: 'נפתחים בכל הארץ, בבת אחת.',
    headlineLine2: 'בואו להיות שותפים',
    headlineRed: 'מהיום הראשון.',
    body: 'כדי שהכלי הזה יהיה מדויק עבורנו, פתחנו קבוצת וואטסאפ שקטה. שם נדייק יחד את שלבי הפיתוח, את חוויית המשתמש, ואת הנושאים הראשונים שיעלו להצבעה. אתם לא מצטרפים למוצר מוגמר. אתם מעצבים אותו.',
    cta: 'להצטרפות לקבוצת המייסדים',
    emailLink: 'הירשמו לעדכון במייל ↓',
    factLabel: 'עובדות · FACTS',
    fact1: 'פתיחה ארצית: כל הרשויות יחד',
    fact2: 'מועד ההצבעה הראשונה',
    proofNumber: '04.08.26',
    proofMeta: 'ההצבעה הראשונה · LIVE',
    quoteLine1: 'אתם לא מספר 10,000.',
    quoteLine2: 'אתם מהמייסדים.',
    arrow: '←',
    live: {
      headlineLine1: 'פתוחים בכל הארץ, בבת אחת.',
      fact2: 'מועד פתיחת ההצבעה',
      proofMeta: 'ההצבעה פתוחה · LIVE',
    },
  },
  en: {
    kicker: 'FROM THE FIELD · DISPATCH',
    datelinePlace: 'Nationwide',
    headlineLine1: 'Opening nationwide, all at once.',
    headlineLine2: 'Come be partners',
    headlineRed: 'from day one.',
    body: 'To make this tool precise for us, we opened a quiet WhatsApp group. There we will refine together the stages of development, the user experience, and the first topics that will go to a vote. You are not joining a finished product. You are shaping it.',
    cta: 'Join the founders group',
    emailLink: 'Sign up for email updates ↓',
    factLabel: 'THE FACTS · FACTS',
    fact1: 'National launch: all municipalities together',
    fact2: 'Date of the first vote',
    proofNumber: '04.08.26',
    proofMeta: 'THE FIRST VOTE · LIVE',
    quoteLine1: 'You are not number 10,000.',
    quoteLine2: 'You are one of the founders.',
    arrow: '→',
    live: {
      headlineLine1: 'Open nationwide, all at once.',
      fact2: 'Voting opened on',
      proofMeta: 'VOTING OPEN · LIVE',
    },
  },
};
