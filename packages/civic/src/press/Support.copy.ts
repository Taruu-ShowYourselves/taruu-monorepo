/**
 * The support page's words: the desk's head, the WhatsApp line, the FAQ
 * archive and the four topic shortcuts.
 */

import type { Locale } from '../i18n/config';

export interface SupportHeroCopy {
  kicker: string;
  headline: string;
  headlineRed: string;
  standfirst: string;
}

export const SUPPORT_HERO_COPY: Record<Locale, SupportHeroCopy> = {
  he: {
    kicker: 'מרכז התמיכה · אנשים אמיתיים',
    headline: 'יש שאלה?',
    headlineRed: 'יש תשובה.',
    standfirst:
      'כל מה שרציתם לדעת על הצבעה, אימות, כסף ופרטיות, במקום אחד. לא מצאתם? כתבו לנו בוואטסאפ, אנחנו אנשים אמיתיים.',
  },
  en: {
    kicker: 'Support desk · Real people',
    headline: 'Have a question?',
    headlineRed: 'There is an answer.',
    standfirst:
      'Everything you wanted to know about voting, verification, money and privacy, in one place. Did not find it? Write to us on WhatsApp - we are real people.',
  },
};

export interface SupportFlowCopy {
  waKicker: string;
  waTitle: string;
  waText: string;
  waCta: string;
  faqKicker: string;
  faqTitle: string;
  faqText: string;
  faqMore: string;
  topicsKicker: string;
  topics: { label: string; blurb: string }[];
  arrow: string;
}

export const SUPPORT_FLOW_COPY: Record<Locale, SupportFlowCopy> = {
  he: {
    waKicker: 'קו חי · אנשים אמיתיים',
    waTitle: 'דברו איתנו בוואטסאפ',
    waText: 'אין רובוטים ואין תורים. כתבו לנו בקבוצת הפיילוט. אנשים אמיתיים עונים, בדרך כלל מהר.',
    waCta: 'פתחו שיחה בוואטסאפ',
    faqKicker: 'ארכיון · שאלות ותשובות',
    faqTitle: 'שאלות נפוצות',
    faqText: 'תשובות ברורות לשאלות שכולם שואלים: הצבעה, אימות, כסף ופרטיות, בלי ז\'רגון.',
    faqMore: 'למאגר השאלות הנפוצות',
    topicsKicker: 'קיצורי דרך לפי נושא',
    topics: [
      { label: 'הצבעה', blurb: 'איך מצביעים, מתי, וכמה זה עולה.' },
      { label: 'אימות', blurb: 'איך מוודאים שכל קול הוא תושב אמיתי.' },
      { label: 'כסף', blurb: 'ההצבעה חינם. מה כן עולה ולאן הכסף הולך.' },
      { label: 'פרטיות', blurb: 'מה אנחנו יודעים עליכם ומה לא.' },
    ],
    arrow: '←',
  },
  en: {
    waKicker: 'Live line · Real people',
    waTitle: 'Talk to us on WhatsApp',
    waText: 'No robots and no queues. Write to us in the pilot group. Real people answer, usually fast.',
    waCta: 'Open a WhatsApp chat',
    faqKicker: 'Archive · Questions and answers',
    faqTitle: 'Frequently asked questions',
    faqText: 'Clear answers to the questions everyone asks: voting, verification, money and privacy, without the jargon.',
    faqMore: 'To the FAQ archive',
    topicsKicker: 'Shortcuts by topic',
    topics: [
      { label: 'Voting', blurb: 'How to vote, when, and what it costs.' },
      { label: 'Verification', blurb: 'How we make sure every vote is one real resident.' },
      { label: 'Money', blurb: 'Voting is free. What does cost, and where the money goes.' },
      { label: 'Privacy', blurb: 'What we know about you, and what we do not.' },
    ],
    arrow: '→',
  },
};
