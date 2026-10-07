'use client';

import { Suspense, useEffect, useState } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { BENTO_COPY } from '@sync/civic/press/Bento.copy';
import { VOTER_SEAL_PLATE } from '@sync/civic/press/ActSettings.copy';
import { useAuth } from '@/providers/AuthProvider';
import { NewsButton } from '@/components/press/NewsButton';
import {
  redirectToFacebookAuth,
  redirectToInstagramAuth,
} from '@/services/auth';
import {
  getIdentityLevelLabel,
  getIdentityLevelDescription,
  IDENTITY_SCORE_MAX,
} from '@sync/shared';
import type { SocialProof, IdentityScore } from '@sync/shared';
import { BentoMain } from '@/components/press/bento/BentoChrome';
import { PlateTile } from '@/components/press/bento/PlateTile';
import { Sheet } from '@/components/press/bento/Sheet';
import { Notch, Tile } from '@/components/press/bento/Tile';
import { Tag, Title, TitleSm } from '@/components/press/bento/type';
import { FlowLoading } from '@/components/press/act/ActTiles';
import type { Locale } from '@/lib/i18n';
import act from '@/components/press/act/Act.module.css';
import { SettingsDesk, SettingsHead, SettingsMessage } from '../SettingsSheet';
import styles from './page.module.css';

interface SocialProofsData {
  socialProofs: SocialProof[];
  identityScore: IdentityScore;
}

function SocialConnectionsContent() {
  const { locale: rawLocale } = useParams<{ locale: string }>();
  const locale: Locale = rawLocale === 'en' ? 'en' : 'he';
  const plates = BENTO_COPY[locale];
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, isAuthenticated, isLoading } = useAuth();
  const [data, setData] = useState<SocialProofsData | null>(null);
  const [dataLoading, setDataLoading] = useState(true);
  const [disconnecting, setDisconnecting] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Check for success/error from URL params
  useEffect(() => {
    const success = searchParams.get('success');
    const error = searchParams.get('error');

    if (success) {
      const platformNames: Record<string, string> = {
        facebook: 'פייסבוק',
        instagram: 'אינסטגרם',
      };
      setSuccessMessage(`${platformNames[success] || success} חובר בהצלחה.`);
      // Clear URL params
      router.replace('/settings/social-connections');
    }

    if (error) {
      setErrorMessage(decodeURIComponent(error));
      router.replace('/settings/social-connections');
    }
  }, [searchParams, router]);

  // Fetch social proofs
  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.push('/sign-in?redirect=/settings/social-connections');
      return;
    }

    const fetchData = async () => {
      try {
        const response = await fetch('/api/social/proofs');
        if (response.ok) {
          const result = await response.json();
          setData(result);
        }
      } catch (error) {
        console.error('Error fetching social proofs:', error);
      } finally {
        setDataLoading(false);
      }
    };

    if (isAuthenticated) {
      fetchData();
    }
  }, [isLoading, isAuthenticated, router]);

  const handleConnectFacebook = () => {
    if (user?.id) {
      redirectToFacebookAuth(user.id);
    }
  };

  const handleConnectInstagram = () => {
    if (user?.id) {
      redirectToInstagramAuth(user.id);
    }
  };

  const handleDisconnect = async (platform: string) => {
    setDisconnecting(platform);
    try {
      const response = await fetch(`/api/social/proofs?platform=${platform}`, {
        method: 'DELETE',
      });

      if (response.ok) {
        const result = await response.json();
        setData(result);
        setSuccessMessage(`${platform === 'facebook' ? 'פייסבוק' : 'אינסטגרם'} נותק בהצלחה`);
      } else {
        const error = await response.json();
        setErrorMessage(error.error || 'שגיאה בניתוק');
      }
    } catch (error) {
      setErrorMessage('שגיאה בניתוק');
    } finally {
      setDisconnecting(null);
    }
  };

  if (isLoading || dataLoading) {
    return <FlowLoading page="settings-social-connections" label="טוען…" plate={plates.plates[2]} />;
  }

  const socialProofs = data?.socialProofs || [];
  const identityScore = data?.identityScore || user?.identityScore;
  const googleProof = socialProofs.find((p) => p.platform === 'google');
  const facebookProof = socialProofs.find((p) => p.platform === 'facebook');
  const instagramProof = socialProofs.find((p) => p.platform === 'instagram');

  return (
    <BentoMain page="settings-social-connections">
      <SettingsDesk
        page="social-connections"
        locale={locale}
        label="חיבור רשתות חברתיות"
        plate={plates.plates[2]}
        context={
          /* Info */
          <section className={styles.info}>
            <TitleSm as="h2">למה לחבר רשתות חברתיות?</TitleSm>
            <ul className={act.rows}>
              <li>
                <i className={act.dot} aria-hidden />
                <span>
                  <strong>אימות זהות.</strong> כל חשבון מחובר מוסיף שכבת אימות
                  נוספת.
                </span>
              </li>
              <li>
                <i className={act.dot} aria-hidden />
                <span>
                  <strong>ציון גבוה יותר.</strong> ציון זהות גבוה מאפשר השתתפות
                  בהצבעות שדורשות רמת אימות גבוהה.
                </span>
              </li>
              <li>
                <i className={act.dot} aria-hidden />
                <span>
                  <strong>אמינות.</strong> משתמשים עם ציון גבוה נחשבים אמינים יותר
                  בקהילה.
                </span>
              </li>
            </ul>
          </section>
        }
      >
        <SettingsHead
          kicker="הגדרות · CONNECTIONS"
          title={
            <>
              חיבור <span className={act.red}>רשתות חברתיות.</span>
            </>
          }
          standfirst="כל חשבון מחובר מוסיף נקודות לציון הזהות. ציון גבוה נדרש לחלק מההצבעות."
        />

        {/* Messages */}
        {successMessage && (
          <SettingsMessage
            tone="ok"
            text={successMessage}
            dismissLabel="סגור"
            onDismiss={() => setSuccessMessage(null)}
          />
        )}

        {errorMessage && (
          <SettingsMessage
            tone="error"
            text={errorMessage}
            dismissLabel="סגור"
            onDismiss={() => setErrorMessage(null)}
          />
        )}

        {/* Identity score */}
        <section className={styles.scoreCard}>
          <div className={styles.scoreHeader}>
            <TitleSm as="h2">ציון זהות</TitleSm>
            <Tag dot>{getIdentityLevelLabel(identityScore?.level || 'basic')}</Tag>
          </div>

          <div className={styles.scoreProgress}>
            <div className={styles.progressBar}>
              <div
                className={styles.progressFill}
                style={{
                  inlineSize: `${((identityScore?.total || 0) / IDENTITY_SCORE_MAX) * 100}%`,
                }}
                aria-hidden
              />
            </div>
            <span className={styles.scoreValue}>
              {identityScore?.total || 0}/{IDENTITY_SCORE_MAX}
            </span>
          </div>

          <p className={styles.scoreDescription}>
            {getIdentityLevelDescription(identityScore?.level || 'basic')}
          </p>

          <dl className={styles.scoreBreakdown}>
            <div className={styles.breakdownItem}>
              <dt>Google</dt>
              <dd>{identityScore?.breakdown?.google || 0} נקודות</dd>
            </div>
            <div className={styles.breakdownItem}>
              <dt>Facebook</dt>
              <dd>{identityScore?.breakdown?.facebook || 0} נקודות</dd>
            </div>
            <div className={styles.breakdownItem}>
              <dt>Instagram</dt>
              <dd>{identityScore?.breakdown?.instagram || 0} נקודות</dd>
            </div>
          </dl>
        </section>
      </SettingsDesk>

      {/* Connections */}
      <Sheet composition="column" label="חשבונות מחוברים">
        <Tile area="head" kind="paper" mark={1}>
          <Title>חשבונות מחוברים</Title>
        </Tile>

        <Tile area="strip" kind="paper" mark={2} className={styles.connections}>
          <ul className={styles.rows}>
              {/* Google - always connected */}
              <li className={`${styles.row} ${styles.connected}`}>
                <div className={styles.rowInfo}>
                  <span className={styles.rowIcon} aria-hidden>
                    G
                  </span>
                  <div className={styles.rowText}>
                    <h3>Google</h3>
                    <p className={styles.rowMeta}>{googleProof?.email || user?.email}</p>
                  </div>
                </div>
                <div className={styles.rowStatus}>
                  <span className={styles.statusOn}>
                    <span aria-hidden>✓ </span>מחובר
                  </span>
                  <span className={styles.points}>+40 נקודות</span>
                </div>
              </li>

              {/* Facebook */}
              <li className={`${styles.row} ${facebookProof ? styles.connected : ''}`}>
                <div className={styles.rowInfo}>
                  <span className={styles.rowIcon} aria-hidden>
                    f
                  </span>
                  <div className={styles.rowText}>
                    <h3>Facebook</h3>
                    {facebookProof ? (
                      <p className={styles.rowMeta}>
                        {facebookProof.displayName || facebookProof.email}
                      </p>
                    ) : (
                      <p className={styles.rowMeta}>+30 נקודות לציון</p>
                    )}
                  </div>
                </div>
                <div className={styles.rowStatus}>
                  {facebookProof ? (
                    <>
                      <span className={styles.statusOn}>
                        <span aria-hidden>✓ </span>מחובר
                      </span>
                      <span className={styles.points}>+30 נקודות</span>
                      <NewsButton
                        variant="outline"
                        size="sm"
                        onClick={() => handleDisconnect('facebook')}
                        disabled={disconnecting === 'facebook'}
                      >
                        {disconnecting === 'facebook' ? 'מנתק…' : 'נתק'}
                      </NewsButton>
                    </>
                  ) : (
                    <>
                      <span className={styles.statusOff}>
                        <span aria-hidden>○ </span>לא מחובר
                      </span>
                      <NewsButton
                        variant="ink"
                        size="sm"
                        onClick={handleConnectFacebook}
                      >
                        חברו Facebook
                      </NewsButton>
                    </>
                  )}
                </div>
              </li>

              {/* Instagram */}
              <li className={`${styles.row} ${instagramProof ? styles.connected : ''}`}>
                <div className={styles.rowInfo}>
                  <span className={styles.rowIcon} aria-hidden>
                    <svg viewBox="0 0 24 24" fill="currentColor" width="22" height="22">
                      <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z" />
                    </svg>
                  </span>
                  <div className={styles.rowText}>
                    <h3>Instagram</h3>
                    {instagramProof ? (
                      <p className={styles.rowMeta}>@{instagramProof.displayName}</p>
                    ) : (
                      <p className={styles.rowMeta}>+30 נקודות לציון</p>
                    )}
                  </div>
                </div>
                <div className={styles.rowStatus}>
                  {instagramProof ? (
                    <>
                      <span className={styles.statusOn}>
                        <span aria-hidden>✓ </span>מחובר
                      </span>
                      <span className={styles.points}>+30 נקודות</span>
                      <NewsButton
                        variant="outline"
                        size="sm"
                        onClick={() => handleDisconnect('instagram')}
                        disabled={disconnecting === 'instagram'}
                      >
                        {disconnecting === 'instagram' ? 'מנתק…' : 'נתק'}
                      </NewsButton>
                    </>
                  ) : (
                    <>
                      <span className={styles.statusOff}>
                        <span aria-hidden>○ </span>לא מחובר
                      </span>
                      <NewsButton
                        variant="ink"
                        size="sm"
                        onClick={handleConnectInstagram}
                      >
                        חברו Instagram
                      </NewsButton>
                    </>
                  )}
                </div>
              </li>
          </ul>
        </Tile>

        <Tile area="foot" kind="paper" mark={3} className={styles.foot}>
          <p className={act.note}>
            אנחנו לא מפרסמים בשמכם או משתפים את המידע שלכם. החיבור משמש לאימות
            זהות בלבד.
          </p>
          <div className={act.actions}>
            <NewsButton
              variant="outline"
              size="md"
              onClick={() => router.push('/dashboard')}
              trailing={<span aria-hidden>←</span>}
            >
              חזרה ללוח הבקרה
            </NewsButton>
          </div>
        </Tile>

        <PlateTile area="tall" plate={VOTER_SEAL_PLATE[locale]} mark={4} className={act.plateTall}>
          <Notch corner="top-end" mark={5}>
            <Tag dot>{VOTER_SEAL_PLATE[locale].name}</Tag>
          </Notch>
        </PlateTile>
      </Sheet>
    </BentoMain>
  );
}

// Cast Suspense for React 19 type compatibility
const SuspenseWrapper = Suspense as any;

export default function SocialConnectionsPage() {
  const { locale: rawLocale } = useParams<{ locale: string }>();
  const locale: Locale = rawLocale === 'en' ? 'en' : 'he';
  return (
    <SuspenseWrapper
      fallback={
        <FlowLoading
          page="settings-social-connections"
          label="טוען…"
          plate={BENTO_COPY[locale].plates[2]}
        />
      }
    >
      <SocialConnectionsContent />
    </SuspenseWrapper>
  );
}
