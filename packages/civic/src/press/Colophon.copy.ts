/**
 * The colophon's words, shared by the section and the zero-DOM canvas (which
 * cannot take a React module into its bundle).
 */

import type { Locale } from '../i18n/config';

export interface ColophonCopy {
  kicker: string;
  subHead: string;
  subHeadRed: string;
  subHeadRedLive: string;
  liveFlag: string;
  wordmark: string;
  tagline: string;
  foundersCta: string;
  contactLabel: string;
  arrow: string;
  navLabel: string;
  productHead: string;
  about: string;
  votes: string;
  economics: string;
  treasury: string;
  supportHead: string;
  faq: string;
  pricing: string;
  contact: string;
  legalHead: string;
  privacy: string;
  terms: string;
  refund: string;
  copyright: string;
  credit: string;
}

export const COLOPHON_COPY: Record<Locale, ColophonCopy> = {
  he: {
    kicker: 'הישארו מעודכנים · SUBSCRIBE',
    subHead: 'אל תפספסו את',
    subHeadRed: 'ההצבעה הראשונה.',
    subHeadRedLive: 'ההצבעה הבאה.',
    liveFlag: 'ההצבעה פתוחה · LIVE',
    wordmark: 'תַּרְאוּ',
    tagline: 'פלטפורמה אזרחית. מודדים, מאמתים, מנגישים.',
    foundersCta: 'קבוצת המייסדים',
    contactLabel: 'כתבו לנו',
    arrow: '←',
    navLabel: 'ניווט תחתון',
    productHead: 'המוצר',
    about: 'אודות',
    votes: 'הצבעות',
    economics: 'כלכלה אזרחית',
    treasury: 'שקיפות הקרן',
    supportHead: 'תמיכה',
    faq: 'שאלות נפוצות',
    pricing: 'תמחור',
    contact: 'יצירת קשר',
    legalHead: 'משפטי',
    privacy: 'מדיניות פרטיות',
    terms: 'תנאי שימוש',
    refund: 'מדיניות החזרים',
    copyright: '© 2026 תַּרְאוּ · כל הזכויות שמורות',
    credit: 'נבנה באהבה · saharbarak.dev',
  },
  en: {
    kicker: 'Stay updated · הישארו מעודכנים',
    subHead: 'Don’t miss',
    subHeadRed: 'the first vote.',
    subHeadRedLive: 'the next vote.',
    liveFlag: 'Voting is open · LIVE',
    wordmark: 'Taruu',
    tagline: 'A civic platform. We measure, we verify, we make it public.',
    foundersCta: 'The founders’ group',
    contactLabel: 'Write to us',
    arrow: '→',
    navLabel: 'Footer navigation',
    productHead: 'Product',
    about: 'About',
    votes: 'Votes',
    economics: 'Civic economics',
    treasury: 'Treasury transparency',
    supportHead: 'Support',
    faq: 'FAQ',
    pricing: 'Pricing',
    contact: 'Contact',
    legalHead: 'Legal',
    privacy: 'Privacy policy',
    terms: 'Terms of use',
    refund: 'Refund policy',
    copyright: '© 2026 Taruu · All rights reserved',
    credit: 'Built with love · saharbarak.dev',
  },
};
