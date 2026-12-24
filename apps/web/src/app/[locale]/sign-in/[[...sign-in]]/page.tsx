'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { SIGN_IN_COPY } from '@sync/civic/press/ActAuth.copy';
import { useAuth } from '@/providers/AuthProvider';
import { safeRedirect } from '@/lib/safeRedirect';
import { takeReturn } from '@/lib/auth/postAuthReturn';
import type { Locale } from '@/lib/i18n';
import { localePrefix } from '@/lib/i18n';
import { MembershipDesk } from './MembershipDesk';

export default function SignInPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { locale: rawLocale } = useParams<{ locale: string }>();
  const locale: Locale = rawLocale === 'en' ? 'en' : 'he';
  const t = SIGN_IN_COPY[locale];
  const { signInWithGoogle, isAuthenticated, isLoading } = useAuth();
  const [error, setError] = useState<string | null>(null);
  const [connecting, setConnecting] = useState(false);

  // The Google callback lands on this screen with its code; that round trip ends in
  // AuthProvider, which sends the reader on (lib/auth/postAuthReturn). This screen moves
  // only a reader who opened it already signed in, so the two never race.
  const [isCallback] = useState(() => searchParams.has('code'));

  // Redirect if already authenticated
  useEffect(() => {
    if (isCallback || !isAuthenticated || isLoading) return;
    // Never push an unvalidated query param: an absolute URL here is an
    // open redirect off the back of a successful sign-in.
    router.push(safeRedirect(searchParams.get('redirect'), takeReturn('/dashboard')));
  }, [isAuthenticated, isCallback, isLoading, router, searchParams]);

  // The OAuth redirect unloads the page mid-"connecting"; a bfcache restore
  // (back button) would otherwise revive it with the CTA stuck disabled.
  useEffect(() => {
    const reset = () => setConnecting(false);
    window.addEventListener('pageshow', reset);
    return () => window.removeEventListener('pageshow', reset);
  }, []);

  // Handle error from URL
  useEffect(() => {
    const errorParam = searchParams.get('error');
    if (errorParam) {
      const errorMessages: Record<string, string> = {
        auth_failed: t.errors.authFailed,
        state_mismatch: t.errors.stateMismatch,
        callback_failed: t.errors.callbackFailed,
        access_denied: t.errors.accessDenied,
      };
      setError(errorMessages[errorParam] || t.errors.generic);
    }
  }, [searchParams, t]);

  const handleGoogleSignIn = () => {
    // The OAuth redirect takes 1-3s to leave the page; without a local pending
    // state the tap appears to do nothing and invites a second click.
    setError(null);
    setConnecting(true);
    // The page's `redirect` survives the round trip only as a parked return.
    const redirect = searchParams.get('redirect');
    void signInWithGoogle(redirect === null ? undefined : safeRedirect(redirect, '/dashboard'));
  };

  return (
    <MembershipDesk
      page="sign-in"
      locale={locale}
      t={t}
      error={error}
      pending={isLoading || connecting}
      connecting={connecting}
      onGoogle={handleGoogleSignIn}
      switchHref={`${localePrefix(locale)}/sign-up`}
    />
  );
}
