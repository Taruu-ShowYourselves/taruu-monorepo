'use client';

import { useCallback, type MouseEvent } from 'react';
import { usePathname } from 'next/navigation';
import { localePath, type Locale } from '@/lib/i18n';
import { useAuth } from '@/providers/AuthProvider';
import { isPlainClick, returnTargetOf, signInHrefOf } from './sign-in-return';

/**
 * Sign in with Google and come back here (docs/HOME_CANVAS_BUILD.md §4.0): `href` is the sign-in
 * page carrying this page as its `redirect`, the way in without script and for a click that opens
 * a new tab; `signIn` starts the Google round trip with this page, query and all, as its return;
 * `onClick` takes a plain click into `signIn` and leaves every other click to the link.
 */
export function useSignInHere(locale: Locale): {
  readonly href: string;
  readonly signIn: () => void;
  readonly onClick: (event: MouseEvent<HTMLAnchorElement>) => void;
} {
  const pathname = usePathname() ?? localePath(locale);
  const { signInWithGoogle } = useAuth();
  const signIn = useCallback(() => {
    const { pathname: here, search } = window.location;
    void signInWithGoogle(returnTargetOf(locale, here, search));
  }, [locale, signInWithGoogle]);
  const onClick = useCallback(
    (event: MouseEvent<HTMLAnchorElement>) => {
      if (!isPlainClick(event)) return;
      event.preventDefault();
      signIn();
    },
    [signIn]
  );
  return { href: signInHrefOf(locale, returnTargetOf(locale, pathname)), signIn, onClick };
}
