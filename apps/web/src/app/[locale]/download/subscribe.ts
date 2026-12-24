/**
 * Where the email sign-up stands: the colophon carries the app call
 * (docs/HOME_CANVAS_BUILD.md §4.7), so the ask by email lives on the download
 * page, in its own sheet. Every link to it is built here.
 */
import { navHref, type Locale } from '@/lib/i18n';

/** The sign-up sheet's anchor on the download page. */
export const SUBSCRIBE_ID = 'subscribe';

/** The sign-up from another page: the download page, at its sheet. */
export const subscribeHref = (locale: Locale): string =>
  navHref(locale, `download#${SUBSCRIBE_ID}`);
