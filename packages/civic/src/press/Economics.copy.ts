/**
 * The economics page's words: the civic economy's claim and its flow, the
 * live dashboard, the ledger loop, the two tracks, the page's own questions
 * and the founders' ask.
 */

import { BAG_FEE_SHARE } from '@sync/shared';
import type { Locale } from '../i18n/config';
import type { LaunchWords } from '../launch';

/** The BAG fee share's split, as services/bags launches every BAG with it. */
const FUND_PCT = BAG_FEE_SHARE.municipality;
const PLATFORM_PCT = BAG_FEE_SHARE.platform;

export interface EconHeroCopy {
  kicker: string;
  edition: string;
  headlineLead: string;
  headlineAccent: string;
  standfirst: string;
  foundersCta: string;
  howItWorks: string;
  flowHead: string;
  flowAria: string;
  flow: { kind: 'vote' | 'fund' | 'impact'; label: string }[];
  /** Direction-semantic arrow: Hebrew ←, English →. */
  arrow: string;
}

export const ECON_HERO_COPY: Record<Locale, EconHeroCopy> = {
  he: {
    kicker: 'הכלכלה האזרחית · ECONOMICS',
    edition: 'תַּרְאוּ · גיליון כלכלה',
    headlineLead: 'איך הצבעה אחת בונה קהילה',
    headlineAccent: 'שמשפיעה.',
    standfirst:
      'כל הצבעה מקבלת BAG משלה ב-bags.fm: מטבע ממים מבוסס בלוקצ׳יין שמאפשר לאנשים מבחוץ להשקיע בתנועה הכלכלית של ההצבעה, בדיוק כמו במניה, ולתמוך בביצוע ההחלטה של הרוב. ככל שה-BAG גדל, כך לנושא יותר משאבים אמיתיים מאחוריו. כל עסקה גלויה.',
    foundersCta: 'להצטרפות לקבוצת המייסדים',
    howItWorks: 'איך זה עובד ↓',
    flowHead: 'מסלול ההשפעה · THE FLOW',
    flowAria: 'הצבעה זורמת אל קרן קהילתית ואל השפעה אמיתית',
    flow: [
      { kind: 'vote', label: 'הצבעה' },
      { kind: 'fund', label: 'קרן קהילתית' },
      { kind: 'impact', label: 'השפעה אמיתית' },
    ],
    arrow: '←',
  },
  en: {
    kicker: 'CIVIC ECONOMICS',
    edition: 'Taruu · the economics edition',
    headlineLead: 'How one vote builds a community',
    headlineAccent: 'that carries weight.',
    standfirst:
      'Every vote gets its own BAG on bags.fm: a blockchain-based meme coin that lets outsiders invest in the economic momentum of the vote, much as they would in a share, and back carrying out the majority decision. The larger the BAG grows, the more real resources stand behind the topic. Every transaction is visible.',
    foundersCta: 'Join the founders group',
    howItWorks: 'How it works ↓',
    flowHead: 'THE FLOW',
    flowAria: 'A vote flows into a community fund and into real impact',
    flow: [
      { kind: 'vote', label: 'Vote' },
      { kind: 'fund', label: 'Community fund' },
      { kind: 'impact', label: 'Real impact' },
    ],
    arrow: '→',
  },
};

export interface EconDashboardCopy {
  kicker: string;
  headlineLead: string;
  headlineAccent: string;
  standfirst: string;
  loadError: string;
  preLaunchTitle: string;
  preLaunchBody: string;
  trendingTitle: string;
  statRaised: string;
  statActiveVotes: string;
  statVoters: string;
  statMunicipalities: string;
  /** BCP 47 tag for the currency and count formatting. */
  numberLocale: string;
}

export const ECON_DASHBOARD_COPY: Record<Locale, LaunchWords<EconDashboardCopy>> = {
  he: {
    kicker: 'הדשבורד החי · LIVE',
    headlineLead: 'כל שקל בקרן',
    headlineAccent: 'גלוי בזמן אמת.',
    standfirst:
      'נתונים חיים מכל הרשויות המקומיות ברשת. שקיפות מלאה, בלי חדרים סגורים.',
    loadError: 'לא הצלחנו לטעון את הנתונים כרגע.',
    preLaunchTitle: 'הדשבורד החי ייפתח עם ההצבעה הראשונה.',
    preLaunchBody:
      'כשהקרן הקהילתית הראשונה תיפתח, כל גיוס, עסקה ומגמה יופיעו כאן בזמן אמת.',
    trendingTitle: 'BAGS מובילים ב-bags.fm',
    statRaised: 'סה״כ גויס לקרנות',
    statActiveVotes: 'הצבעות פעילות',
    statVoters: 'קולות שהוצבעו',
    statMunicipalities: 'רשויות מקומיות',
    numberLocale: 'he-IL',
    live: { preLaunchTitle: 'הדשבורד החי יתמלא עם הקולות הראשונים.' },
  },
  en: {
    kicker: 'THE LIVE DASHBOARD · LIVE',
    headlineLead: 'Every shekel in the fund',
    headlineAccent: 'is visible in real time.',
    standfirst:
      'Live figures from every municipality on the network. Full transparency, no closed rooms.',
    loadError: 'We could not load the figures right now.',
    preLaunchTitle: 'The live dashboard opens with the first vote.',
    preLaunchBody:
      'When the first community fund opens, every raise, transaction and trend appears here in real time.',
    trendingTitle: 'Leading BAGS on bags.fm',
    statRaised: 'Total raised for funds',
    statActiveVotes: 'Active votes',
    statVoters: 'Ballots cast',
    statMunicipalities: 'Municipalities',
    numberLocale: 'en-GB',
    live: { preLaunchTitle: 'The live dashboard fills in with the first ballots.' },
  },
};

export type FlywheelIcon = 'resident' | 'coin' | 'globe' | 'trade' | 'split' | 'award';

export interface FlywheelStep {
  id: string;
  title: string;
  description: string;
  icon: FlywheelIcon;
}

export interface FlywheelCopy {
  kicker: string;
  headlineLead: string;
  headlineAccent: string;
  steps: FlywheelStep[];
  resultLabel: string;
  resultLead: string;
  resultNum: string;
  resultTail: string;
  revenueTitle: string;
  colStream: string;
  colSource: string;
  colAllocation: string;
  revenueStreams: { stream: string; source: string; allocation: string }[];
  noteHead: string;
  sustainabilityPoints: string[];
  /** Connector between nodes; the loop glyph is direction-neutral. */
  connector: string;
}

export const ECON_FLYWHEEL_COPY: Record<Locale, FlywheelCopy> = {
  he: {
    kicker: 'גלגל התנופה · THE LEDGER LOOP',
    headlineLead: 'כל הצבעה מפעילה מחזור כלכלי',
    headlineAccent: 'סביב הנושא.',
    steps: [
      { id: 'local', title: 'תושב מקומי', description: 'מצביע חינם, מאומת זהות ו-GPS', icon: 'resident' },
      { id: 'coin', title: 'BAG נוצר ב-bags.fm', description: 'מטבע של ההצבעה, על בלוקצ׳יין ציבורי', icon: 'coin' },
      { id: 'external', title: 'תומך חיצוני', description: 'מזהה נושא שחשוב לו', icon: 'globe' },
      { id: 'trade', title: 'קונה את ה-BAG', description: 'תמיכה שמייצרת עמלות', icon: 'trade' },
      { id: 'fees', title: 'עמלות מחולקות', description: `${FUND_PCT}% מחלק העמלות לקרן הרשות, ${PLATFORM_PCT}% לפלטפורמה`, icon: 'split' },
      { id: 'result', title: 'תוצאה נקבעת', description: 'תעודה דיגיטלית לכל משתתף', icon: 'award' },
    ],
    resultLabel: 'התוצאה',
    resultLead: 'הצבעה ',
    resultNum: 'אחת',
    resultTail: ' יכולה לרכז מאחורי הנושא משאבים אמיתיים, לא רק קול.',
    revenueTitle: 'זרמי הכנסה',
    colStream: 'זרם',
    colSource: 'מקור',
    colAllocation: 'הקצאה',
    revenueStreams: [
      { stream: 'יצירת הצבעה', source: '₪50 להצבעה חדשה', allocation: 'תפעול הפלטפורמה' },
      { stream: 'עמלות מסחר', source: 'העמלה של bags.fm על כל עסקה', allocation: `${FUND_PCT}% לקרן · ${PLATFORM_PCT}% לפלטפורמה` },
      { stream: 'רכישות חיצוניות', source: 'תמיכה → BAGS ב-bags.fm', allocation: '100% לקופת הקרן' },
    ],
    noteHead: 'ללא תלות במשקיעים חיצוניים',
    sustainabilityPoints: [
      'הפלטפורמה מתקיימת מהיום הראשון',
      'הרשויות מרוויחות, לא מוציאות',
      'התושבים מצביעים ומקבלים תעודה דיגיטלית',
      'תומכים חיצוניים מקבלים נכס סחיר ושקוף',
    ],
    connector: '←',
  },
  en: {
    kicker: 'THE LEDGER LOOP',
    headlineLead: 'Every vote sets an economic cycle turning',
    headlineAccent: 'around the topic.',
    steps: [
      { id: 'local', title: 'Local resident', description: 'Votes free, identity and GPS verified', icon: 'resident' },
      { id: 'coin', title: 'A BAG is created on bags.fm', description: "The vote's coin, on a public blockchain", icon: 'coin' },
      { id: 'external', title: 'Outside backer', description: 'Spots a topic that matters to them', icon: 'globe' },
      { id: 'trade', title: 'Buys the BAG', description: 'Support that generates fees', icon: 'trade' },
      { id: 'fees', title: 'Fees are split', description: `${FUND_PCT}% of the fee share to the municipality's fund, ${PLATFORM_PCT}% to the platform`, icon: 'split' },
      { id: 'result', title: 'A result is set', description: 'A digital certificate for every participant', icon: 'award' },
    ],
    resultLabel: 'The result',
    resultLead: '',
    resultNum: 'One',
    resultTail: ' vote can gather real resources behind a topic, not just a voice.',
    revenueTitle: 'Revenue streams',
    colStream: 'Stream',
    colSource: 'Source',
    colAllocation: 'Allocation',
    revenueStreams: [
      { stream: 'Creating a vote', source: '₪50 per new vote', allocation: 'Platform operations' },
      { stream: 'Trading fees', source: "bags.fm's fee on every trade", allocation: `${FUND_PCT}% to the fund · ${PLATFORM_PCT}% to the platform` },
      { stream: 'Outside purchases', source: 'Support → BAGS on bags.fm', allocation: '100% to the fund' },
    ],
    noteHead: 'No dependence on outside investors',
    sustainabilityPoints: [
      'The platform sustains itself from day one',
      'Municipalities earn rather than spend',
      'Residents vote and receive a digital certificate',
      'Outside backers receive a tradable, transparent asset',
    ],
    connector: '→',
  },
};

export type TrackIcon =
  | 'shield'
  | 'eye'
  | 'vote'
  | 'badge'
  | 'chart'
  | 'wallet'
  | 'globe'
  | 'coin'
  | 'trend';

export interface TrackStep {
  number: string;
  title: string;
  description: string;
  icon: TrackIcon;
}

export interface EconTracksCopy {
  kicker: string;
  headlineLead: string;
  headlineAccent: string;
  standfirst: string;
  residentTitle: string;
  residentBadge: string;
  residentSteps: TrackStep[];
  supporterTitle: string;
  supporterBadge: string;
  supporterSteps: TrackStep[];
  feeTitle: string;
  feeSub: string;
}

export const ECON_TRACKS_COPY: Record<Locale, EconTracksCopy> = {
  he: {
    kicker: 'שני מסלולים · TWO TRACKS',
    headlineLead: 'איך משתתפים: כתושב או',
    headlineAccent: 'כתומך.',
    standfirst:
      'תושב מקומי שמצביע בנושאים של העיר שלו, או תומך חיצוני שמזרים משאבים לנושא שחשוב לו.',
    residentTitle: 'לתושבים',
    residentBadge: 'מצביעים מאומתים',
    residentSteps: [
      { number: '1', title: 'אימות זהות', description: 'התחברות עם Google, אימות טלפון ומיקום ב-GPS', icon: 'shield' },
      { number: '2', title: 'צפייה בהצבעות פעילות', description: 'נושאים בעיר שלך שדורשים הכרעה', icon: 'eye' },
      { number: '3', title: 'הצבעה בחינם', description: 'בחירת העמדה שאתה מאמין בה', icon: 'vote' },
      { number: '4', title: 'תעודת מצביע מאומת', description: 'הוכחה דיגיטלית להשתתפות שלך', icon: 'badge' },
      { number: '5', title: 'מעקב אחר הקרן', description: 'רואים את הכסף נאסף בזמן אמת', icon: 'chart' },
    ],
    supporterTitle: 'לתומכים',
    supporterBadge: 'תמיכה מכל העולם',
    supporterSteps: [
      { number: '1', title: 'חיבור ארנק', description: 'חיבור ארנק לתמיכה מכל מקום בעולם', icon: 'wallet' },
      { number: '2', title: 'גילוי נושאים מובילים', description: 'נושאים אזרחיים שחשובים לך', icon: 'globe' },
      { number: '3', title: 'רכישת BAGS ב-bags.fm', description: 'תמיכה בנושאים שאתה מאמין בהם', icon: 'coin' },
      { number: '4', title: 'מסחר לפי הסנטימנט', description: 'הערך משקף את מידת התמיכה בנושא', icon: 'trend' },
      { number: '5', title: 'תעודת תומך קהילתי', description: 'תג שמתקבל בסיום ההצבעה', icon: 'badge' },
    ],
    feeTitle: 'מחלק העמלות של כל BAG זורמים לקרן הקהילתית של הרשות',
    feeSub: `${PLATFORM_PCT}% מממנים את התחזוקה והפיתוח של הפלטפורמה`,
  },
  en: {
    kicker: 'TWO TRACKS',
    headlineLead: 'How to take part: as a resident or',
    headlineAccent: 'as a backer.',
    standfirst:
      'A local resident voting on their own city\'s topics, or an outside backer sending resources to a topic that matters to them.',
    residentTitle: 'For residents',
    residentBadge: 'Verified voters',
    residentSteps: [
      { number: '1', title: 'Verify identity', description: 'Sign in with Google, verify phone and GPS location', icon: 'shield' },
      { number: '2', title: 'See the active votes', description: 'Topics in your city awaiting a decision', icon: 'eye' },
      { number: '3', title: 'Vote for free', description: 'Choose the position you believe in', icon: 'vote' },
      { number: '4', title: 'Verified-voter certificate', description: 'Digital proof of your participation', icon: 'badge' },
      { number: '5', title: 'Follow the fund', description: 'Watch the money gather in real time', icon: 'chart' },
    ],
    supporterTitle: 'For backers',
    supporterBadge: 'Support from anywhere',
    supporterSteps: [
      { number: '1', title: 'Connect a wallet', description: 'Connect a wallet to back a topic from anywhere in the world', icon: 'wallet' },
      { number: '2', title: 'Find the leading topics', description: 'Civic topics that matter to you', icon: 'globe' },
      { number: '3', title: 'Buy BAGS on bags.fm', description: 'Back the topics you believe in', icon: 'coin' },
      { number: '4', title: 'Trade on sentiment', description: 'The value reflects how much support a topic carries', icon: 'trend' },
      { number: '5', title: 'Community-supporter certificate', description: 'A badge issued when the vote ends', icon: 'badge' },
    ],
    feeTitle: "of each BAG's fee share flows to the municipality's community fund",
    feeSub: `${PLATFORM_PCT}% funds the upkeep and development of the platform`,
  },
};

export interface EconFaqCopy {
  kicker: string;
  headlineLead: string;
  headlineAccent: string;
  standfirst: string;
  faqs: { question: string; answer: string }[];
}

const HE_FAQS = [
  {
    question: 'למה לא פשוט לתרום ישירות?',
    answer:
      'כי כל הצבעה מקבלת BAG משלה ב-bags.fm, וה-BAG יוצר שוק. אתה לא רק תורם, אלא מחזיק נכס שמייצג את התמיכה שלך, בדיוק כמו במניה. אם יותר אנשים משקיעים, ה-BAG שווה יותר. זה יוצר תמריץ לשתף ולהפיץ את הנושא.',
  },
  {
    question: 'מה קורה לכסף?',
    answer:
      `${FUND_PCT}% מחלק העמלות של ה-BAG זורם לקרן הקהילתית, ו-${PLATFORM_PCT}% מממן את הפלטפורמה. המסחר ב-BAG גלוי על בלוקצ׳יין ציבורי, ופנקס הקרן פתוח בעמוד הקרן.`,
  },
  {
    question: 'האם זה קריפטו?',
    answer:
      'כן, אבל אתה לא צריך לדעת כלום על קריפטו כדי להשתמש. תושבים מצביעים חינם, בלי ארנק ובלי מטבעות. הקריפטו עובד מאחורי הקלעים כדי להבטיח שקיפות ואבטחה.',
  },
  {
    question: 'למה בחרתם דווקא ב-bags.fm?',
    answer:
      'bags.fm נותן מסילה כלכלית עצמאית שאי-אפשר לסגור: הכסף, ה-BAGS והקרן רצים על בלוקצ\'יין ציבורי, ולא על שרת של גורם יחיד שאפשר ללחוץ עליו או לכבות. כל BAG שקוף וכל עסקה ניתנת לבדיקה. המבנה מתאים למה שאנחנו עושים: כלכלה אזרחית, שליטה בכסף הקהילתי ושקיפות מול רשויות ומיסוי.',
  },
  {
    question: 'מה אם אני לא גר בישראל?',
    answer:
      'אפשר לתמוך בקהילות ישראליות מכל מקום בעולם על ידי רכישת ה-BAG של ההצבעה ב-bags.fm. צריך ארנק קריפטו ומטבע לרכישה. כשההצבעה מסתיימת מתקבלת תעודת "תומך קהילתי".',
  },
  {
    question: 'מה זו התעודה הדיגיטלית ולמה אני צריך אותה?',
    answer:
      'התעודה (NFT) היא רשומה דיגיטלית שמוכיחה שהשתתפת בהצבעה ספציפית. היא נשארת איתך, חתומה בבלוקצ\'יין.',
  },
  {
    question: 'איך הפלטפורמה מרוויחה כסף?',
    answer:
      `${PLATFORM_PCT}% מחלק העמלות של כל BAG, ודמי יצירת הצבעות. אנחנו לא תלויים במשקיעים חיצוניים. המודל הכלכלי מתקיים מעצמו מהיום הראשון.`,
  },
  {
    question: 'מה קורה כשההצבעה מסתיימת?',
    answer:
      'כשהצבעה מסתיימת: ה-BAG של ההצבעה נקפא (אי אפשר לסחור בו יותר), הכספים מועברים לקרן הקהילתית, ותעודות דיגיטליות מונפקות לכל המשתתפים: "מצביע מאומת" לתושבים ו"תומך קהילתי" לתומכים החיצוניים.',
  },
  {
    question: 'האם זה בטוח?',
    answer:
      'כן. תשלומים עוברים דרך Merchant of Record ישראלי, הזהות מאומתת עם Google ומספר טלפון, והמקום בצ׳ק-אין GPS חד-פעמי. כל הקוד פתוח לביקורת.',
  },
];

const EN_FAQS = [
  {
    question: 'Why not just donate directly?',
    answer:
      'Because every vote gets its own BAG on bags.fm, and the BAG creates a market. You are not only donating - you hold an asset that represents your support, much like a share. If more people invest, the BAG is worth more. That gives people a reason to share the topic and spread it.',
  },
  {
    question: 'What happens to the money?',
    answer:
      `${FUND_PCT}% of the BAG's fee share flows to the community fund, and ${PLATFORM_PCT}% funds the platform. Trading in the BAG is visible on a public blockchain, and the fund's ledger is open on the treasury page.`,
  },
  {
    question: 'Is this crypto?',
    answer:
      'Yes, but you need to know nothing about crypto to use it. Residents vote for free, with no wallet and no coins. The crypto works behind the scenes to guarantee transparency and security.',
  },
  {
    question: 'Why bags.fm specifically?',
    answer:
      'bags.fm gives an independent economic rail that cannot be shut down: the money, the BAGS and the fund run on a public blockchain rather than on one party\'s server that can be leaned on or switched off. Every BAG is transparent and every transaction is auditable. The structure fits what we do: civic economics, community control of community money, and transparency towards authorities and tax.',
  },
  {
    question: 'What if I do not live in Israel?',
    answer:
      "You can support Israeli communities from anywhere in the world by buying the vote's BAG on bags.fm. You need a crypto wallet and a coin to buy with. When the vote ends you receive a \"community supporter\" certificate.",
  },
  {
    question: 'What is the digital certificate and why do I need it?',
    answer:
      'The certificate (an NFT) is a digital record proving you took part in a specific vote. It stays with you, signed on the blockchain.',
  },
  {
    question: 'How does the platform make money?',
    answer:
      `${PLATFORM_PCT}% of each BAG's fee share, and the vote-creation fees. We do not depend on outside investors. The economic model sustains itself from day one.`,
  },
  {
    question: 'What happens when a vote ends?',
    answer:
      'When a vote ends the vote\'s BAG freezes (it can no longer be traded), the funds move to the community fund, and digital certificates are issued to every participant: "verified voter" for residents and "community supporter" for outside backers.',
  },
  {
    question: 'Is it safe?',
    answer:
      'Yes. Payments go through an Israeli Merchant of Record, identity is verified with Google and a phone number, and place with a one-time GPS check-in. All the code is open to audit.',
  },
];

export const ECON_FAQ_COPY: Record<Locale, EconFaqCopy> = {
  he: {
    kicker: 'שאלות נפוצות · FAQ',
    headlineLead: 'כל מה שרציתם לשאול על',
    headlineAccent: 'הכלכלה האזרחית.',
    standfirst: "בלי ז'רגון ובלי אותיות קטנות. תשובות ישירות.",
    faqs: HE_FAQS,
  },
  en: {
    kicker: 'FREQUENTLY ASKED · FAQ',
    headlineLead: 'Everything you wanted to ask about',
    headlineAccent: 'civic economics.',
    standfirst: 'No jargon and no small print. Straight answers.',
    faqs: EN_FAQS,
  },
};

export interface EconCtaCopy {
  kicker: string;
  headlineLead: string;
  headlineAccent: string;
  standfirst: string;
  foundersCta: string;
  trustStats: { value: string; label: string }[];
  /** Direction-semantic arrow: Hebrew ←, English →. */
  arrow: string;
}

export const ECON_CTA_COPY: Record<Locale, LaunchWords<EconCtaCopy>> = {
  he: {
    kicker: 'נפתחים בכל הארץ · 04.08.26',
    headlineLead: 'מוכנים להפוך קול אחד',
    headlineAccent: 'לכוח קהילתי?',
    standfirst:
      'הצטרפו לקהילת התושבים שבונה את הקרן הראשונה. הצטרפות חינם, בלי התחייבות.',
    foundersCta: 'להצטרפות לקבוצת המייסדים',
    trustStats: [
      { value: 'חינם', label: 'עלות הצבעה' },
      { value: `${FUND_PCT}%`, label: 'מעמלות ה-BAG לקרן' },
      { value: 'תעודה', label: 'לכל משתתף' },
    ],
    arrow: '←',
    live: { kicker: 'פתוחים בכל הארץ מאז 04.08.26' },
  },
  en: {
    kicker: 'OPENING NATIONWIDE · 04.08.26',
    headlineLead: 'Ready to turn one voice',
    headlineAccent: 'into community power?',
    standfirst:
      'Join the residents building the first fund. Joining is free, with no commitment.',
    foundersCta: 'Join the founders group',
    trustStats: [
      { value: 'Free', label: 'cost of a vote' },
      { value: `${FUND_PCT}%`, label: 'of BAG fees to the fund' },
      { value: 'Certificate', label: 'for every participant' },
    ],
    arrow: '→',
    live: { kicker: 'OPEN NATIONWIDE SINCE 04.08.26' },
  },
};
