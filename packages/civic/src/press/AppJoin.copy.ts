/**
 * The home's last sheet, before the colophon (docs/HOME_VOTE_DESK.md §2):
 * the account's ask beside the app. Only what is new here is written here;
 * the rest is what the sign-up desk, the bar, the ask and the bento already
 * print, read from their modules. The app tile's notice and its stamp are
 * the download page's (`DOWNLOAD_HERO_COPY`), read at render through
 * `wordsAt`, so they turn when that page's words do.
 */

import type { Locale } from '../i18n/config';
import { SIGN_UP_COPY } from './ActAuth.copy';
import { BENTO_COPY, type BentoLink } from './Bento.copy';
import { HOW_TO_JOIN_COPY } from './HowToJoin.copy';
import { MASTHEAD_COPY } from './Masthead.copy';

/** The stores whose badges the sheet prints. */
export type AppStoreName = 'appStore' | 'googlePlay';

export interface AppJoinCopy {
  readonly kicker: string;
  /** The sheet's heading (h2) and its accessible name. */
  readonly title: string;
  readonly lede: string;
  /** The sheet's one filled action. */
  readonly signUp: BentoLink;
  /** The quiet way back in, beside it. */
  readonly signIn: BentoLink;
  /** What a signed-in reader is offered in their place: the way on to their board. */
  readonly onward: BentoLink;
  readonly app: {
    /** The site's own page about the app: what the code and the badges open. */
    readonly href: string;
    readonly lede: string;
    /** The code's accessible name: what it opens. */
    readonly qrLabel: string;
    /** Each badge's alternative text: the words printed on it. */
    readonly badges: Readonly<Record<AppStoreName, string>>;
  };
}

/** The words this sheet adds: the app tile's line, the code's name, the badges' own words. */
const OWN: Record<Locale, AppJoinCopy['app']> = {
  he: {
    href: 'download',
    lede: 'סרקו את הקוד בטלפון כדי לפתוח את עמוד האפליקציה.',
    qrLabel: 'קוד QR לעמוד האפליקציה של תַּרְאוּ',
    badges: { appStore: 'להורדה ב-App Store', googlePlay: 'כעת ב-Google Play' },
  },
  en: {
    href: 'download',
    lede: 'Scan the code with your phone to open the app’s page.',
    qrLabel: 'QR code for the Taruu app page',
    badges: { appStore: 'Download on the App Store', googlePlay: 'Get it on Google Play' },
  },
};

const appJoinOf = (locale: Locale): AppJoinCopy => {
  const signUp = SIGN_UP_COPY[locale];
  const masthead = MASTHEAD_COPY[locale];
  return {
    kicker: HOW_TO_JOIN_COPY[locale].kicker,
    title: `${signUp.titleLead} ${signUp.titleRed}`,
    lede: signUp.freeNote,
    signUp: BENTO_COPY[locale].proofCta,
    signIn: { label: masthead.signIn, href: 'sign-in' },
    onward: { label: masthead.accountRows.dashboard, href: 'dashboard' },
    app: OWN[locale],
  };
};

export const APP_JOIN_COPY: Record<Locale, AppJoinCopy> = {
  he: appJoinOf('he'),
  en: appJoinOf('en'),
};
