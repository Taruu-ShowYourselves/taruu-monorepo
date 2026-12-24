/**
 * Where a reader who signs in from the chrome lands once the Google round
 * trip is over: the page they signed in from (docs/HOME_CANVAS_BUILD.md §4.0).
 *
 * OAuth drops arbitrary query parameters, so the target is parked
 * client-side under the key the OAuth callback consumes
 * (`AuthProvider`: `sessionStorage['taruu.post_auth_redirect']`, read through
 * `safeRedirect`, its default the dashboard), and the no-script link carries
 * it as the sign-in page's `redirect`. Pure; parking itself is `lib/auth/postAuthReturn`.
 */
import { localePath, localePrefix, type Locale } from '@/lib/i18n';
import { safeRedirect } from '@/lib/safeRedirect';

/** The page in view as a same-origin path, or the locale's home when it is not one. */
export const returnTargetOf = (locale: Locale, pathname: string, search = ''): string =>
  safeRedirect(`${pathname}${search}`, localePath(locale));

/** The sign-in page with the target as its `redirect`: the way in without script. */
export const signInHrefOf = (locale: Locale, target: string): string =>
  `${localePrefix(locale)}/sign-in?redirect=${encodeURIComponent(target)}`;

/** A click that means "follow here": the primary button, no modifier asking for a new tab or window. */
export const isPlainClick = (event: {
  readonly button: number;
  readonly metaKey: boolean;
  readonly ctrlKey: boolean;
  readonly shiftKey: boolean;
  readonly altKey: boolean;
}): boolean =>
  event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
