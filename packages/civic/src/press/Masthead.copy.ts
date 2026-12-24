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
  /** The menu's rest, under the primary row: one flat list, no headings. */
  navMore: NavItem[];
  accountMenuAriaLabel: string;
  accountRows: { dashboard: string; profile: string; socialConnections: string };
  signOut: string;
  foundersGroup: string;
  signIn: string;
  /**
   * The OTHER edition's name, in its own language: the language control's
   * accessible name (the control itself shows the language glyph).
   */
  switchLabel: string;
}

/**
 * The primary row is places a reader ACTS in - their edition, what the public
 * has already decided, the national desk. The mandate register stands where
 * the ballot list used to: an open ballot is reachable from every desk and
 * every feed card, while the register of decisions had no door of its own.
 * The menu's rest is the three doors a reader still comes looking for: every
 * open ballot, the agenda, and how it works. What is explanatory, financial,
 * institutional or legal belongs to the colophon (`BentoFoot`) or to a door
 * on the page it belongs to - the roster from the Knesset desk, the case from
 * how-it-works, the coin from the agenda's money desk - not to the menu.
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
    navMore: [
      { label: 'כל ההצבעות', href: 'votes' },
      { label: 'סדר היום', href: 'explore' },
      { label: 'איך זה עובד?', href: 'how-it-works' },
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
    switchLabel: 'English',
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
      { label: 'All votes', href: 'votes' },
      { label: 'The agenda', href: 'explore' },
      { label: 'How does it work?', href: 'how-it-works' },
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
