/**
 * The vote desk's words (docs/SITE_BENTO.md §5, §6): the vote page, the
 * proposal form's rail, the payment return and the pilot's rail. The vote
 * page's own copy moved here whole; the proposal form and the pilot stay
 * Hebrew-only in their flows, so this module carries only what their bento
 * rails add around them. The ballot's copy stays in `ParticipationFlow`,
 * where the receipt-honesty suite reads it.
 */

import type { Locale } from '../i18n/config';

export interface VoteDetailCopy {
  readonly loading: string;
  readonly timeEnded: string;
  readonly daysUnit: string;
  readonly hoursUnit: string;
  readonly notFound: string;
  readonly loadError: string;
  readonly loadErrorNetwork: string;
  readonly linkCopied: string;
  readonly errorLead: string;
  readonly backToVotes: string;
  /** What else the reader can open when a vote cannot be shown. */
  readonly missingKicker: string;
  readonly missingLead: string;
  readonly archiveKicker: string;
  readonly archiveCta: string;
  /** Back glyph is direction-semantic: mirrored between RTL and LTR. */
  readonly backGlyph: string;
  readonly back: string;
  /** Edition line composes `${editionActivePrefix}${timeRemaining}${editionActiveSuffix}`. */
  readonly editionActivePrefix: string;
  readonly editionActiveSuffix: string;
  readonly editionEnded: string;
  readonly liveKicker: string;
  readonly tallyKicker: string;
  readonly votesStat: string;
  readonly optionsStat: string;
  readonly remainingStat: string;
  readonly proposalKicker: string;
  readonly by: string;
  readonly docSummaryAria: string;
  readonly docSummaryKicker: string;
  readonly docLink: string;
  readonly docSummaryNote: string;
  readonly factSheetAria: string;
  readonly factSheetKicker: string;
  readonly factSource: string;
  readonly factSourceValue: string;
  readonly factItemType: string;
  readonly discussionSuffix: string;
  readonly factKnesset: string;
  readonly knessetNumPrefix: string;
  readonly factSession: string;
  readonly sessionNumPrefix: string;
  readonly factOrdinal: string;
  readonly agendaItemPrefix: string;
  readonly factDoc: string;
  readonly docFallback: string;
  /** Includes its trailing glyph: direction-semantic, mirrored between RTL and LTR. */
  readonly agendaLink: string;
  readonly contextAria: string;
  readonly contextKicker: string;
  readonly contextKnessetLead: string;
  readonly contextLocalLead: string;
  readonly rulesKicker: string;
  readonly contextItem1: string;
  readonly contextItem2: string;
  readonly contextItem3: string;
  readonly datesKicker: string;
  readonly openedOn: string;
  readonly closesOn: string;
  readonly closedOn: string;
  readonly share: string;
  readonly resultsAria: string;
  readonly resultsKicker: string;
  readonly verifiedVotes: string;
  readonly votesUnit: string;
  readonly votedMessage: string;
  readonly metaVerified: string;
  readonly metaOneVote: string;
  readonly certKicker: string;
}

export const VOTE_DETAIL_COPY: Record<Locale, VoteDetailCopy> = {
  he: {
    loading: 'טוענים את ההצבעה…',
    timeEnded: 'הסתיים',
    daysUnit: 'ימים',
    hoursUnit: 'שעות',
    notFound: 'ההצבעה לא נמצאה',
    loadError: 'שגיאה בטעינת ההצבעה',
    loadErrorNetwork: 'שגיאה בטעינת ההצבעה. בדקו את חיבור האינטרנט.',
    linkCopied: 'הקישור הועתק ללוח',
    errorLead: 'לא ניתן לטעון את פרטי ההצבעה',
    backToVotes: 'חזרה להצבעות',
    missingKicker: 'איפה עוד לחפש',
    missingLead: 'הצבעות פתוחות מופיעות בעמוד ההצבעות. הצבעות שהסתיימו נשמרות בארכיון, עם התוצאות שלהן.',
    archiveKicker: 'הצבעות שהסתיימו',
    archiveCta: 'לארכיון ההצבעות',
    backGlyph: '↳',
    back: 'חזרה',
    editionActivePrefix: 'פעיל · נותרו ',
    editionActiveSuffix: '',
    editionEnded: 'ההצבעה הסתיימה',
    liveKicker: 'הצבעה חיה · ',
    tallyKicker: 'הספירה',
    votesStat: 'קולות',
    optionsStat: 'אפשרויות',
    remainingStat: 'נותרו',
    proposalKicker: 'ההצעה',
    by: 'מאת',
    docSummaryAria: 'תקציר המסמך',
    docSummaryKicker: 'מה על השולחן',
    docLink: 'למסמך הרשמי המלא ↗',
    docSummaryNote: 'תקציר אוטומטי מתוך המסמך הרשמי. הנוסח המחייב הוא המקור.',
    factSheetAria: 'רקע',
    factSheetKicker: 'רקע',
    factSource: 'מקור',
    factSourceValue: 'סדר היום של מליאת הכנסת',
    factItemType: 'סוג הסעיף',
    discussionSuffix: ' · דיון',
    factKnesset: 'כנסת',
    knessetNumPrefix: 'ה-',
    factSession: 'ישיבת מליאה',
    sessionNumPrefix: 'מס׳ ',
    factOrdinal: 'מיקום בסדר היום',
    agendaItemPrefix: 'סעיף ',
    factDoc: 'מסמך רשמי',
    docFallback: 'למסמך המלא',
    agendaLink: 'לסדר היום המלא של הכנסת ←',
    contextAria: 'ההקשר',
    contextKicker: 'מה מודדים כאן',
    contextKnessetLead:
      'הנושא עומד על סדר יומה של מליאת הכנסת. ההצבעה כאן רצה במקביל להליך הרשמי ומודדת דבר אחד: איפה עומד הרוב האזרחי, כדי שעמדת הציבור תעמוד, שקופה ומאומתת, מול עמדת הבית.',
    contextLocalLead:
      'הנושא עלה מהשטח. ההצבעה מודדת את עמדת הרוב של התושבים המאומתים, ומייצרת תמונת מצב אחת ברורה שמוגשת לרשות. קשה להתעלם ממספר.',
    rulesKicker: 'כך נספר כל קול',
    contextItem1: 'כל קול מאומת בזהות ובמיקום ונספר פעם אחת בלבד: קול אחד לתושב, בלי כפילויות.',
    contextItem2:
      'התוצאות פתוחות לכולם בזמן אמת; בסיום ההצבעה התמונה המלאה נשמרת כרשומה ציבורית קבועה.',
    contextItem3:
      'ההצבעה אינה מחייבת משפטית. היא עמדה אזרחית מדודה, שנועדה לעמוד מול מקבלי ההחלטות.',
    datesKicker: 'מועדים',
    openedOn: 'נפתחה',
    closesOn: 'נסגרת',
    closedOn: 'נסגרה',
    share: 'שתפו את ההצבעה',
    resultsAria: 'תוצאות',
    resultsKicker: 'תוצאות',
    verifiedVotes: 'קולות מאומתים',
    votesUnit: 'קולות',
    votedMessage: 'הצבעתכם נרשמה ונספרה',
    metaVerified: 'מאומת · זהות + GPS',
    metaOneVote: 'קול אחד לתושב מאומת',
    certKicker: 'התעודה שלכם',
  },
  en: {
    loading: 'Loading the vote…',
    timeEnded: 'Ended',
    daysUnit: 'days',
    hoursUnit: 'hours',
    notFound: 'The vote was not found',
    loadError: 'Error loading the vote',
    loadErrorNetwork: 'Error loading the vote. Check your internet connection.',
    linkCopied: 'Link copied to clipboard',
    errorLead: 'The vote details could not be loaded',
    backToVotes: 'Back to votes',
    missingKicker: 'Where else to look',
    missingLead: 'Open votes are listed on the votes page. Votes that have ended are kept in the archive, with their results.',
    archiveKicker: 'Votes that have ended',
    archiveCta: 'Open the vote archive',
    backGlyph: '↲',
    back: 'Back',
    editionActivePrefix: 'Active · ',
    editionActiveSuffix: ' remaining',
    editionEnded: 'This vote has ended',
    liveKicker: 'Live vote · ',
    tallyKicker: 'The count',
    votesStat: 'votes',
    optionsStat: 'options',
    remainingStat: 'remaining',
    proposalKicker: 'The proposal',
    by: 'By',
    docSummaryAria: 'Document summary',
    docSummaryKicker: 'What is on the table',
    docLink: 'Full official document ↗',
    docSummaryNote: 'Automated summary of the official document. The binding text is the original.',
    factSheetAria: 'Background',
    factSheetKicker: 'Background',
    factSource: 'Source',
    factSourceValue: 'The Knesset plenum agenda',
    factItemType: 'Item type',
    discussionSuffix: ' · Discussion',
    factKnesset: 'Knesset',
    knessetNumPrefix: 'No. ',
    factSession: 'Plenum session',
    sessionNumPrefix: 'No. ',
    factOrdinal: 'Place on the agenda',
    agendaItemPrefix: 'Item ',
    factDoc: 'Official document',
    docFallback: 'Full document',
    agendaLink: 'Full Knesset agenda →',
    contextAria: 'Context',
    contextKicker: 'What is measured here',
    contextKnessetLead:
      'This matter stands on the agenda of the Knesset plenum. The vote here runs in parallel to the official proceedings and measures one thing: where the civic majority stands, so that the public position, transparent and verified, stands before the position of the House.',
    contextLocalLead:
      'This matter was raised by residents. The vote measures the position of the majority of verified residents, producing one clear picture submitted to the municipality. A number is hard to ignore.',
    rulesKicker: 'How each vote counts',
    contextItem1:
      'Every vote is verified by identity and location and counted exactly once: one vote per resident, no duplicates.',
    contextItem2:
      'Results are open to everyone in real time; when the vote closes, the full picture is preserved as a permanent public record.',
    contextItem3:
      'The vote is not legally binding. It is a measured civic position, meant to stand before decision makers.',
    datesKicker: 'Dates',
    openedOn: 'Opened',
    closesOn: 'Closes',
    closedOn: 'Closed',
    share: 'Share this vote',
    resultsAria: 'Results',
    resultsKicker: 'Results',
    verifiedVotes: 'verified votes',
    votesUnit: 'votes',
    votedMessage: 'Your vote has been recorded and counted',
    metaVerified: 'Verified · identity + GPS',
    metaOneVote: 'One vote per verified resident',
    certKicker: 'Your certificate',
  },
};

/** The proposal form's rail: what each step does, and the rules it submits under. */
export interface CreateRailCopy {
  readonly loading: string;
  /** `{n}` and `{total}` are replaced by the step and the count. */
  readonly stepOf: string;
  readonly steps: readonly { readonly title: string; readonly body: string }[];
  readonly rulesKicker: string;
  readonly rules: readonly string[];
  readonly scopeKicker: string;
  readonly scopeNote: { readonly municipal: string; readonly knesset: string };
  readonly nextKicker: string;
  readonly next: readonly string[];
}

export const CREATE_RAIL_COPY: Record<Locale, CreateRailCopy> = {
  he: {
    loading: 'טוענים את טופס ההצעה…',
    stepOf: 'שלב {n} מתוך {total}',
    steps: [
      {
        title: 'הנושא והזירה',
        body: 'בוחרים לאן ההצעה מופנית, ליישוב שלכם או לכנסת, וכותבים כותרת של 10 תווים לפחות ותיאור של 30 לפחות.',
      },
      {
        title: 'האפשרויות',
        body: 'בין 2 ל-5 אפשרויות שהמצביעים יבחרו ביניהן. שדה שנשאר ריק לא נשלח.',
      },
      {
        title: 'משך ההצבעה',
        body: 'כמה ימים הקלפי תישאר פתוחה: 3, 7, 14 או 30. מתחת לבחירה מופיע הפתק כפי שהמצביעים יראו אותו.',
      },
      {
        title: 'הגשה',
        body: 'בודקים את הסיכום ושולחים. ההצעה עוברת לבדיקת מנהל/ת המרחב לפני פרסום.',
      },
    ],
    rulesKicker: 'לפני ההגשה',
    rules: [
      'צריך חשבון כדי לשלוח. בלי חשבון, השליחה מעבירה אתכם לכניסה.',
      'רק מי שהשלים/ה את האימות יכול/ה להגיש הצעה.',
      'ההגשה ללא תשלום. דמי יצירה של ₪50 נוצרים רק אם ההצעה מאושרת.',
    ],
    scopeKicker: 'לאן ההצעה הולכת',
    scopeNote: {
      municipal: 'הצעה מקומית: עולה לתושבי היישוב שלכם בלבד.',
      knesset: 'הצעה לאומית: עולה לשולחן הכנסת, וכל תושב בארץ יכול לתמוך או להתנגד.',
    },
    nextKicker: 'מה קורה עכשיו',
    next: [
      'מנהל/ת המרחב בודקים את ההצעה.',
      'אם היא מאושרת, היא מתפרסמת ונוצרים דמי היצירה.',
      'מרגע הפרסום התושבים יכולים להצביע.',
    ],
  },
  en: {
    loading: 'Loading the proposal form…',
    stepOf: 'Step {n} of {total}',
    steps: [
      {
        title: 'Topic and arena',
        body: 'Choose where the proposal is addressed, your own town or the Knesset, and write a title of at least 10 characters and a description of at least 30.',
      },
      {
        title: 'The options',
        body: 'Between 2 and 5 options for voters to choose from. A field left empty is not sent.',
      },
      {
        title: 'How long it runs',
        body: 'How many days the ballot stays open: 3, 7, 14 or 30. Under the choice, the ballot prints as voters will see it.',
      },
      {
        title: 'Submit',
        body: 'Check the summary and send it. The proposal goes to the space administrator for review before it is published.',
      },
    ],
    rulesKicker: 'Before you submit',
    rules: [
      'You need an account to send it. Without one, sending takes you to sign in.',
      'Only an account that has completed verification can submit a proposal.',
      'Submitting is free. A ₪50 creation fee is created only if the proposal is approved.',
    ],
    scopeKicker: 'Where it goes',
    scopeNote: {
      municipal: 'A local proposal: it goes to the residents of your town only.',
      knesset: 'A national proposal: it goes to the Knesset’s desk, and every resident in the country can support or oppose it.',
    },
    nextKicker: 'What happens now',
    next: [
      'The space administrator reviews the proposal.',
      'If it is approved, it is published and the creation fee is created.',
      'Once it is published, residents can vote.',
    ],
  },
};

/** The page Green Invoice returns a buyer to. It does not read the provider's status. */
export interface PaymentReturnCopy {
  readonly kicker: string;
  readonly titleLead: string;
  readonly titleRed: string;
  readonly standfirst: string;
  readonly boardCta: string;
  readonly whereKicker: string;
  readonly whereBody: string;
  readonly refundKicker: string;
  readonly refundCta: string;
}

export const PAYMENT_RETURN_COPY: Record<Locale, PaymentReturnCopy> = {
  he: {
    kicker: 'התקבל',
    titleLead: 'התשלום',
    titleRed: 'התקבל.',
    standfirst: 'תודה. אפשר להמשיך מהלוח האישי.',
    boardCta: 'ללוח שלי',
    whereKicker: 'מאיפה הגעתם',
    whereBody: 'חזרתם לכאן מדף התשלום.',
    refundKicker: 'שאלות על חיוב',
    refundCta: 'למדיניות ההחזרים',
  },
  en: {
    kicker: 'Received',
    titleLead: 'Payment',
    titleRed: 'received.',
    standfirst: 'Thank you. You can carry on from your board.',
    boardCta: 'To my board',
    whereKicker: 'Where you came from',
    whereBody: 'You came back here from the checkout page.',
    refundKicker: 'Questions about a charge',
    refundCta: 'Read the refund policy',
  },
};

export type PilotStep = 'intro' | 'role' | 'consent' | 'confirm' | 'done';

/** The pilot's rail: its steps, and why each one is asked. */
export interface PilotRailCopy {
  readonly loading: string;
  readonly empty: string;
  readonly stepsKicker: string;
  readonly steps: Readonly<Record<PilotStep, string>>;
  readonly why: Readonly<Record<PilotStep, { readonly title: string; readonly body: string }>>;
  /** `{n}` is replaced by the count. */
  readonly cohort: string;
}

export const PILOT_RAIL_COPY: Record<Locale, PilotRailCopy> = {
  he: {
    loading: 'טוענים את רשויות הפיילוט…',
    empty: 'אין כרגע רשויות פיילוט פעילות.',
    stepsKicker: 'שלבי ההצטרפות',
    steps: { intro: 'הרשות', role: 'תפקיד', consent: 'מיקום', confirm: 'אישור', done: 'נרשם' },
    why: {
      intro: {
        title: 'מה יש כאן',
        body: 'הנושאים שנרשמו ברשות הפיילוט. הצפייה פתוחה לכולם, וההצבעה לתושבי הרשות בלבד.',
      },
      role: {
        title: 'למה שואלים',
        body: 'תושבים מאשרים את הרשות ומצביעים בנושאים שלה. צופים רואים את הנושאים והתוצאות בלי להצביע.',
      },
      consent: {
        title: 'מה נשלח',
        body: 'קואורדינטות GPS ורמת הדיוק, פעם אחת, כדי לשייך אתכם לרשות. אפשר לדלג ולבחור רשות ידנית.',
      },
      confirm: {
        title: 'מה ייקבע',
        body: 'הרשות שתבחרו היא זו שתוצג לכם באתר. בלי חשבון, האישור מעביר אתכם לכניסה.',
      },
      done: {
        title: 'מה הלאה',
        body: 'הנושאים הפעילים מחכים בעמוד ההצבעות.',
      },
    },
    cohort: '{n} רשויות בפיילוט',
  },
  en: {
    loading: 'Loading the pilot municipalities…',
    empty: 'No pilot municipality is active right now.',
    stepsKicker: 'Joining, step by step',
    steps: { intro: 'The town', role: 'Role', consent: 'Location', confirm: 'Confirm', done: 'Registered' },
    why: {
      intro: {
        title: 'What is here',
        body: 'The topics registered in the pilot municipality. Anyone can follow them; only its residents can vote.',
      },
      role: {
        title: 'Why we ask',
        body: 'Residents confirm their municipality and vote on its topics. Observers see the topics and results without voting.',
      },
      consent: {
        title: 'What is sent',
        body: 'GPS coordinates and their accuracy, once, to match you to a municipality. You can skip this and choose one by hand.',
      },
      confirm: {
        title: 'What this sets',
        body: 'The municipality you choose is the one the site shows you. Without an account, confirming takes you to sign in.',
      },
      done: {
        title: 'What next',
        body: 'The active topics are waiting on the votes page.',
      },
    },
    cohort: '{n} pilot municipalities',
  },
};
