'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { SIGN_UP_COPY } from '@sync/civic/press/ActAuth.copy';
import { useAuth } from '@/providers/AuthProvider';
import { safeRedirect } from '@/lib/safeRedirect';
import type { Locale } from '@/lib/i18n';
import { localePrefix } from '@/lib/i18n';
import { MembershipDesk } from '../../sign-in/[[...sign-in]]/MembershipDesk';

export default function SignUpPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { locale: rawLocale } = useParams<{ locale: string }>();
  const locale: Locale = rawLocale === 'en' ? 'en' : 'he';
  const t = SIGN_UP_COPY[locale];
  const { signInWithGoogle, isAuthenticated, isLoading } = useAuth();
  const [error, setError] = useState<string | null>(null);
  const [connecting, setConnecting] = useState(false);

  // Redirect if already authenticated
  useEffect(() => {
    if (isAuthenticated && !isLoading) {
      router.push(`${localePrefix(locale)}/onboarding`);
    }
  }, [isAuthenticated, isLoading, router, locale]);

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

  const handleGoogleSignUp = () => {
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
      page="sign-up"
      locale={locale}
      t={t}
      error={error}
      pending={isLoading || connecting}
      connecting={connecting}
      onGoogle={handleGoogleSignUp}
      switchHref={`${localePrefix(locale)}/sign-in`}
    />
  );
}
