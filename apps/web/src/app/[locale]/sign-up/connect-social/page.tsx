'use client';

/**
 * The connect-social step after sign-up, printed in two bands
 * (docs/SITE_BENTO.md §5): `split` carries the identity score and the way
 * on, `column` the four sources that raise it. Presentation only: every
 * hook, effect, redirect and handler is the flow's own.
 */

import { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { BENTO_COPY } from '@sync/civic/press/Bento.copy';
import { CONNECT_SOCIAL_COPY } from '@sync/civic/press/ActAuth.copy';
import { BentoMain } from '@/components/press/bento/BentoChrome';
import { Arrow } from '@/components/press/bento/parts';
import { PlateTile } from '@/components/press/bento/PlateTile';
import { Sheet } from '@/components/press/bento/Sheet';
import { Tile } from '@/components/press/bento/Tile';
import { BigFigure, Cta, Display, Kicker, Lede, Tag, Title, TitleSm } from '@/components/press/bento/type';
import { FlowLoading } from '@/components/press/act/ActTiles';
import { NewsButton } from '@/components/press/NewsButton';
import { useAuth } from '@/providers/AuthProvider';
import { getIdentityLevelLabel, IDENTITY_SCORE_MAX, IDENTITY_SCORE_WEIGHTS } from '@sync/shared';
import type { Locale } from '@/lib/i18n';
import { localePrefix } from '@/lib/i18n';
import act from '@/components/press/act/Act.module.css';
import styles from './page.module.css';

/** A source's points, as `IDENTITY_SCORE_WEIGHTS` counts them. */
const pointsOf = (template: string, weight: number): string => template.replace('{n}', String(weight));

export default function ConnectSocialPage() {
  const router = useRouter();
  const { locale: rawLocale } = useParams<{ locale: string }>();
  const locale: Locale = rawLocale === 'en' ? 'en' : 'he';
  const t = CONNECT_SOCIAL_COPY[locale];
  const { user, isAuthenticated, isLoading } = useAuth();
  const [connecting, setConnecting] = useState<string | null>(null);
  const [connectedPlatforms, setConnectedPlatforms] = useState<string[]>([]);
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const [documentStatus, setDocumentStatus] = useState<
    'none' | 'verified' | 'pending_review' | 'rejected'
  >('none');

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.push(`${localePrefix(locale)}/sign-in`);
    }
  }, [isLoading, isAuthenticated, router, locale]);

  const handleConnectFacebook = async () => {
    setConnecting('facebook');
    setConnectionError(null);
    try {
      // Redirect to Facebook OAuth (correct API endpoint path)
      window.location.href = '/api/social/connect/facebook';
    } catch (error) {
      console.error('Facebook connect error:', error);
      setConnectionError(t.errors.facebook);
      setConnecting(null);
    }
  };

  const handleConnectInstagram = async () => {
    setConnecting('instagram');
    setConnectionError(null);
    try {
      // Redirect to Instagram OAuth (correct API endpoint path)
      window.location.href = '/api/social/connect/instagram';
    } catch (error) {
      console.error('Instagram connect error:', error);
      setConnectionError(t.errors.instagram);
      setConnecting(null);
    }
  };

  const handleContinue = () => {
    router.push(`${localePrefix(locale)}/dashboard`);
  };

  const handleSkip = () => {
    router.push(`${localePrefix(locale)}/dashboard`);
  };

  // Check for successful/failed connection from URL params
  // Note: OAuth callbacks redirect to /settings/social-connections, but user may return here
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const connected = params.get('connected') || params.get('success');
    const error = params.get('error');

    if (connected) {
      setConnectedPlatforms((prev) =>
        prev.includes(connected) ? prev : [...prev, connected]
      );
      // Clean up URL
      router.replace(`${localePrefix(locale)}/sign-up/connect-social`);
    }

    if (error) {
      setConnectionError(decodeURIComponent(error));
      router.replace(`${localePrefix(locale)}/sign-up/connect-social`);
    }
  }, [router, locale]);

  // Load existing social proofs from user profile
  useEffect(() => {
    if (user?.socialProofs && Array.isArray(user.socialProofs)) {
      const connected = user.socialProofs.map(
        (proof: { platform: string }) => proof.platform.toLowerCase()
      );
      setConnectedPlatforms(connected);
    }
  }, [user]);

  useEffect(() => {
    if (!isAuthenticated) return;
    fetch('/api/verification/document', { credentials: 'include' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => setDocumentStatus(data?.document?.status ?? 'none'))
      .catch(() => undefined);
  }, [isAuthenticated]);

  if (isLoading) {
    return <FlowLoading page="sign-up-connect-social" label={t.loading} plate={BENTO_COPY[locale].rail} />;
  }

  const currentScore = user?.identityScore?.total || 40;
  const currentLevel = getIdentityLevelLabel(user?.identityScore?.level || 'basic');
  const facebookConnected = connectedPlatforms.includes('facebook');
  const instagramConnected = connectedPlatforms.includes('instagram');
  const documentLabel =
    documentStatus === 'verified'
      ? t.document.ready
      : documentStatus === 'pending_review'
        ? t.document.pending
        : documentStatus === 'rejected'
          ? t.document.rejected
          : null;

  const plates = BENTO_COPY[locale];
  const documentDone = documentStatus === 'verified' || documentStatus === 'pending_review';

  return (
    <BentoMain page="sign-up-connect-social">
      <Sheet composition="split" label={t.kicker}>
        <Tile area="slab" kind="paper" mark={1} className={styles.desk}>
          <Tag dot>{t.kicker}</Tag>
          <Display className={styles.title}>
            {t.titleLead} <span className={act.red}>{t.titleRed}</span>
          </Display>
          <Lede className={styles.standfirst}>{t.standfirst}</Lede>

          <div className={styles.score}>
            <Kicker>{t.scoreLabel}</Kicker>
            <BigFigure>
              {currentScore}/{IDENTITY_SCORE_MAX}
            </BigFigure>
            <div className={styles.track} aria-hidden>
              <span
                className={styles.fill}
                style={{ inlineSize: `${(currentScore / IDENTITY_SCORE_MAX) * 100}%` }}
              />
            </div>
            <p className={styles.level}>
              {t.levelLabel} · {currentLevel}
            </p>
          </div>
        </Tile>

        <PlateTile area="a" plate={plates.rail} mark={2} className={act.plate} />

        <Tile area="text" kind="paper" mark={3} className={styles.text}>
          {connectionError ? (
            <div className={`${act.alert} ${styles.alert}`} role="alert">
              <span aria-hidden>✕</span>
              <p className={styles.alertText}>{connectionError}</p>
              <button
                type="button"
                className={styles.dismiss}
                onClick={() => setConnectionError(null)}
                aria-label={t.errors.dismissLabel}
              >
                ✕
              </button>
            </div>
          ) : (
            <p className={styles.privacy}>
              <i className={act.dot} aria-hidden />
              {t.privacyNote}
            </p>
          )}
        </Tile>

        <Tile area="b" kind="ink" mark={4} className={styles.next}>
          <Kicker>{t.next}</Kicker>
          <p className={styles.nextLine}>{t.nextLine}</p>
          <div className={act.actions}>
            <NewsButton
              variant="red"
              size="lg"
              className={styles.primaryBtn}
              onClick={handleContinue}
              trailing={<Arrow />}
            >
              {connectedPlatforms.length > 0 ? t.continueApp : t.continueWithout}
            </NewsButton>
            {connectedPlatforms.length === 0 && (
              <button type="button" className={styles.skip} onClick={handleSkip}>
                {t.skip}
              </button>
            )}
          </div>
        </Tile>
      </Sheet>

      <Sheet composition="column" label={t.sources.kicker}>
        <Tile area="head" kind="bare" mark={1} className={styles.head}>
          <Kicker>{t.sources.kicker}</Kicker>
          <Title>{t.sources.title}</Title>
        </Tile>

        <Tile area="strip" kind="bare" mark={2}>
          <ul className={styles.sources}>
            <li className={styles.source} data-on={documentStatus === 'verified' || undefined}>
              <span className={styles.glyph} aria-hidden>
                {t.document.glyph}
              </span>
              <TitleSm>{t.document.title}</TitleSm>
              <p className={styles.meta}>
                {documentStatus === 'rejected' ? t.document.rejected : t.document.meta}
              </p>
              <div className={styles.state}>
                {documentDone ? (
                  <span className={styles.on}>
                    <span aria-hidden>{documentStatus === 'verified' ? '✓ ' : '⧗ '}</span>
                    {documentLabel}
                  </span>
                ) : (
                  <NewsButton
                    variant="ink"
                    size="sm"
                    onClick={() => router.push(`${localePrefix(locale)}/verification`)}
                  >
                    {t.document.scan}
                  </NewsButton>
                )}
              </div>
            </li>

            <li className={styles.source} data-on>
              <span className={styles.glyph} aria-hidden>
                G
              </span>
              <TitleSm>Google</TitleSm>
              <p className={styles.meta}>{pointsOf(t.points.google, IDENTITY_SCORE_WEIGHTS.google)}</p>
              <div className={styles.state}>
                <span className={styles.on}>
                  <span aria-hidden>✓ </span>
                  {t.status.connected}
                </span>
              </div>
            </li>

            <li className={styles.source} data-on={facebookConnected || undefined}>
              <span className={styles.glyph} aria-hidden>
                f
              </span>
              <TitleSm>Facebook</TitleSm>
              <p className={styles.meta}>
                {pointsOf(
                  facebookConnected ? t.points.social : t.points.socialMeta,
                  IDENTITY_SCORE_WEIGHTS.facebook
                )}
              </p>
              <div className={styles.state}>
                {facebookConnected ? (
                  <span className={styles.on}>
                    <span aria-hidden>✓ </span>
                    {t.status.connected}
                  </span>
                ) : (
                  <NewsButton
                    variant="ink"
                    size="sm"
                    onClick={handleConnectFacebook}
                    disabled={connecting === 'facebook'}
                  >
                    {connecting === 'facebook' ? t.status.connecting : t.status.connect}
                  </NewsButton>
                )}
              </div>
            </li>

            <li className={styles.source} data-on={instagramConnected || undefined}>
              <span className={styles.glyph} aria-hidden>
                <svg viewBox="0 0 24 24" fill="currentColor" className={styles.glyphMark}>
                  <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z" />
                </svg>
              </span>
              <TitleSm>Instagram</TitleSm>
              <p className={styles.meta}>
                {pointsOf(
                  instagramConnected ? t.points.social : t.points.socialMeta,
                  IDENTITY_SCORE_WEIGHTS.instagram
                )}
              </p>
              <div className={styles.state}>
                {instagramConnected ? (
                  <span className={styles.on}>
                    <span aria-hidden>✓ </span>
                    {t.status.connected}
                  </span>
                ) : (
                  <NewsButton
                    variant="ink"
                    size="sm"
                    onClick={handleConnectInstagram}
                    disabled={connecting === 'instagram'}
                  >
                    {connecting === 'instagram' ? t.status.connecting : t.status.connect}
                  </NewsButton>
                )}
              </div>
            </li>
          </ul>
        </Tile>

        <Tile area="foot" kind="paper" mark={3} className={styles.foot}>
          <p className={act.note}>{t.sources.settingsNote}</p>
          <Cta href={`${localePrefix(locale)}/settings/social-connections`} tone="secondary" onward>
            {t.sources.settingsCta}
          </Cta>
        </Tile>

        <PlateTile area="tall" plate={plates.plates[2]} mark={4} className={act.plateTall} />
      </Sheet>
    </BentoMain>
  );
}
