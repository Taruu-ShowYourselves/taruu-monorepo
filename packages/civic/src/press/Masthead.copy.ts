/**
 * The masthead's words, shared by the component and the diffusion canvas
 * (which cannot take a React module into its bundle).
 */

import type { Locale } from '../i18n/config';

export interface NavItem {
  label: string;
  href: string;
}

export interface MastheadCopy {
  edition: string;
  region: string;
  tagL: string;
  wordmark: string;
  tagR: string;
  homeAriaLabel: string;
  mainNavAriaLabel: string;
  livePulse: string;
  nav: NavItem[];
  more: string;
  navMore: { label: string; items: NavItem[] }[];
  accountMenuAriaLabel: string;
  accountRows: { dashboard: string; profile: string; socialConnections: string };
  signOut: string;
  foundersGroup: string;
  signIn: string;
  /** Label of the OTHER edition - what the switcher link shows. */
  switchLabel: string;
}

/**
 * The primary row is places a reader ACTS in - their edition, what the public
 * has already decided, the national desk. The mandate register stands where
 * the ballot list used to: an open ballot is reachable from every desk and
 * every feed card, while the register of decisions had no door of its own.
 * The full list keeps one, in "more" beside the agenda. Everything
 * explanatory, financial or institutional stays a click away there rather
 * than competing for the same glance.
 */
export const MASTHEAD_COPY: Record<Locale, MastheadCopy> = {
  he: {
    edition: 'מהדורת הפיילוט · גיליון 04',
    region: 'כל הארץ',
    tagL: 'THE PUBLIC LEDGER',
    wordmark: 'תַּרְאוּ',
    tagR: 'מנגנון הקונצנזוס הציבורי',
    homeAriaLabel: 'תַּרְאוּ - דף הבית',
    mainNavAriaLabel: 'ניווט ראשי',
    livePulse: 'דופק חי',
    nav: [
      { label: 'הפיד', href: 'feed' },
      { label: 'המנדט האזרחי', href: 'mandate' },
      { label: 'כנסת ישראל', href: 'knesset' },
    ],
    more: 'עוד',
    // Secondary destinations, grouped so nine links read as three decisions.
    navMore: [
      {
        label: 'להבין',
        items: [
          { label: 'מהי תַּרְאוּ?', href: 'what-is-taruu' },
          { label: 'איך זה עובד?', href: 'how-it-works' },
          { label: 'מצבת הכנסת', href: 'government' },
          { label: 'שאלות נפוצות', href: 'faq' },
        ],
      },
      {
        label: 'הכלכלה',
        items: [
          { label: 'כלכלה אזרחית', href: 'economics' },
          { label: 'שקיפות הקרן', href: 'treasury' },
          { label: 'BAGS', href: 'coin' },
        ],
      },
      {
        label: 'בעיתון',
        items: [
          { label: 'סדר היום', href: 'explore' },
          { label: 'כל ההצבעות', href: 'votes' },
          { label: 'חנות', href: 'store' },
          { label: 'אודות', href: 'about' },
        ],
      },
    ],
    accountMenuAriaLabel: 'תפריט חשבון',
    accountRows: {
      dashboard: 'לוח שלי',
      profile: 'הפרופיל שלי',
      socialConnections: 'חשבונות מקושרים',
    },
    signOut: 'התנתקות',
    foundersGroup: 'קבוצת המייסדים',
    signIn: 'התחברות',
    switchLabel: 'EN',
  },
  en: {
    edition: 'Pilot edition · Issue 04',
    region: 'Nationwide',
    tagL: 'THE PUBLIC LEDGER',
    wordmark: 'Taruu',
    tagR: 'The public consensus mechanism',
    homeAriaLabel: 'Taruu - home page',
    mainNavAriaLabel: 'Main navigation',
    livePulse: 'Live pulse',
    nav: [
      { label: 'The Feed', href: 'feed' },
      { label: 'The civic mandate', href: 'mandate' },
      { label: 'The Knesset', href: 'knesset' },
    ],
    more: 'More',
    navMore: [
      {
        label: 'Understand',
        items: [
          { label: 'What is Taruu?', href: 'what-is-taruu' },
          { label: 'How does it work?', href: 'how-it-works' },
          { label: 'The roster', href: 'government' },
          { label: 'FAQ', href: 'faq' },
        ],
      },
      {
        label: 'The economy',
        items: [
          { label: 'Civic economics', href: 'economics' },
          { label: 'Treasury transparency', href: 'treasury' },
          { label: 'BAGS', href: 'coin' },
        ],
      },
      {
        label: 'In the paper',
        items: [
          { label: 'The agenda', href: 'explore' },
          { label: 'All votes', href: 'votes' },
          { label: 'Store', href: 'store' },
          { label: 'About', href: 'about' },
        ],
      },
    ],
    accountMenuAriaLabel: 'Account menu',
    accountRows: {
      dashboard: 'My board',
      profile: 'My profile',
      socialConnections: 'Linked accounts',
    },
    signOut: 'Sign out',
    foundersGroup: "The founders' group",
    signIn: 'Sign in',
    switchLabel: 'עברית',
  },
};
