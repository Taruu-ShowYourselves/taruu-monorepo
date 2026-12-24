'use client';

/**
 * The desk's way in to have an answer counted (docs/HOME_VOTE_DESK.md): the
 * sign-in page carrying this page, query and all, as its `redirect`, built by
 * the chrome's one rule (`sign-in-return.ts`), so a reader who signs in from
 * the desk comes back to it. The page is read in the browser, through an
 * external store, so the cached home keeps its server render: the server and
 * the first paint carry the locale's home.
 */
import { useSyncExternalStore } from 'react';
import { returnTargetOf, signInHrefOf } from '@/components/press/chrome/sign-in-return';
import { localePath, type Locale } from '@/lib/i18n';

const onNavigation = (change: () => void): (() => void) => {
  window.addEventListener('popstate', change);
  return () => {
    window.removeEventListener('popstate', change);
  };
};

export function useSignInHref(locale: Locale): string {
  const target = useSyncExternalStore(
    onNavigation,
    () => returnTargetOf(locale, window.location.pathname, window.location.search),
    () => localePath(locale)
  );
  return signInHrefOf(locale, target);
}
