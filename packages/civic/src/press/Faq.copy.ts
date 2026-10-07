/**
 * The FAQ page's words: its head, the search and filter controls, the empty
 * state and the WhatsApp escalation. The questions themselves are the page's
 * own data (app/[locale]/faq/data/faqData.ts).
 */

import type { Locale } from '../i18n/config';

export interface FAQHeroCopy {
  kicker: string;
  headlineStart: string;
  headlineAccent: string;
  standfirst: string;
}

export const FAQ_HERO_COPY: Record<Locale, FAQHeroCopy> = {
  he: {
    kicker: 'מרכז העזרה · שאלות ותשובות',
    headlineStart: 'יש שאלה?',
    headlineAccent: 'יש תשובה.',
    standfirst: 'כל מה שרציתם לדעת על הצבעה, אימות, כסף ופרטיות, במקום אחד.',
  },
  en: {
    kicker: 'Help Center · Questions and Answers',
    headlineStart: 'Have a question?',
    headlineAccent: 'There is an answer.',
    standfirst: 'Everything you wanted to know about voting, verification, money, and privacy, in one place.',
  },
};

export interface FAQListCopy {
  srTitle: string;
  searchLabel: string;
  searchPlaceholder: string;
  filterLabel: string;
  filterAriaLabel: string;
  allLabel: string;
  emptyText: string;
  escalateKicker: string;
  escalateTitleStart: string;
  escalateTitleAccent: string;
  ctaLabel: string;
  ctaGlyph: string;
}

export const FAQ_LIST_COPY: Record<Locale, FAQListCopy> = {
  he: {
    srTitle: 'רשימת שאלות נפוצות',
    searchLabel: 'חיפוש',
    searchPlaceholder: 'חפשו נושא, מילה או שאלה…',
    filterLabel: 'סינון לפי נושא',
    filterAriaLabel: 'סינון שאלות לפי נושא',
    allLabel: 'הכול',
    emptyText: 'לא מצאנו נושא כזה. נסו ניסוח אחר, או הציעו אותו כהצבעה חדשה.',
    escalateKicker: 'עדיין תקועים?',
    escalateTitleStart: 'לא מצאתם? כתבו לנו בוואטסאפ,',
    escalateTitleAccent: 'אנחנו אנשים אמיתיים.',
    ctaLabel: 'דברו איתנו בוואטסאפ',
    ctaGlyph: '←',
  },
  en: {
    srTitle: 'List of frequently asked questions',
    searchLabel: 'Search',
    searchPlaceholder: 'Search a topic, a word, or a question…',
    filterLabel: 'Filter by topic',
    filterAriaLabel: 'Filter questions by topic',
    allLabel: 'All',
    emptyText: 'We could not find that topic. Try different wording, or propose it as a new vote.',
    escalateKicker: 'Still stuck?',
    escalateTitleStart: 'Didn’t find it? Write to us on WhatsApp,',
    escalateTitleAccent: 'we are real people.',
    ctaLabel: 'Talk to us on WhatsApp',
    ctaGlyph: '→',
  },
};
