/**
 * The site chrome's own words (docs/HOME_CANVAS_BUILD.md §4.0, §4.7, §4.8):
 * the app call the bar, the footer and the home's floating call print, the
 * member's notifications and account, and the footer's closing line. What
 * the masthead (`MASTHEAD_COPY`: the menu, sign-in, the account rows) and the
 * colophon (`COLOPHON_COPY`: the link columns, the tagline, the contacts)
 * already say is read from their modules. Pure: no React.
 */
import type { Locale } from '../i18n/config';

export interface ChromeCopy {
  /** Every app call opens the site's own page about the app (no store link until launch). */
  readonly appHref: string;
  /** The app call: the bar's filled control and the footer's button. */
  readonly appCall: string;
  /** The footer's code, read aloud: what it opens. */
  readonly appCodeLabel: string;
  /** The member's notifications: where the bell goes, and its name. */
  readonly notificationsHref: string;
  readonly notifications: string;
  /** The account button's name, with the member's first name when the profile has one. */
  readonly account: (firstName: string) => string;
  /** The home's floating call, by the width it prints at, over the line under it. */
  readonly float: {
    readonly desk: string;
    readonly phone: string;
    readonly line: string;
  };
  /** The footer's closing line. */
  readonly footHeadline: string;
}

export const CHROME_COPY: Record<Locale, ChromeCopy> = {
  he: {
    appHref: 'download',
    appCall: 'להורדת האפליקציה',
    appCodeLabel: 'קוד QR לעמוד האפליקציה של תַּרְאוּ',
    notificationsHref: 'settings/notifications',
    notifications: 'התראות',
    account: (firstName) => (firstName ? `החשבון שלכם: ${firstName}` : 'החשבון שלכם'),
    float: {
      desk: 'להצביע מהטלפון',
      phone: 'להצביע באפליקציה',
      line: 'להורדת האפליקציה של תַּרְאוּ',
    },
    footHeadline: 'עושים דמוקרטיה.',
  },
  en: {
    appHref: 'download',
    appCall: 'Get the app',
    appCodeLabel: 'QR code for the Taruu app page',
    notificationsHref: 'settings/notifications',
    notifications: 'Notifications',
    account: (firstName) => (firstName ? `Your account: ${firstName}` : 'Your account'),
    float: {
      desk: 'Vote from your phone',
      phone: 'Vote in the app',
      line: 'Get the Taruu app',
    },
    footHeadline: 'Doing democracy.',
  },
};
