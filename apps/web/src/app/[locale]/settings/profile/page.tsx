'use client';

import { Suspense, useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useAuth } from '@/providers/AuthProvider';
import { NewsButton } from '@/components/press/NewsButton';
import { PressInput } from '@/components/press/PressInput/PressInput';
import { PressFormCard } from '@/components/press/PressForm';
import type { UserProfile } from '@sync/shared';
import { BENTO_COPY } from '@sync/civic/press/Bento.copy';
import { PROFILE_COPY } from '@sync/civic/press/ActSettings.copy';
import { BentoMain } from '@/components/press/bento/BentoChrome';
import { TitleSm } from '@/components/press/bento/type';
import { FlowLoading } from '@/components/press/act/ActTiles';
import type { Locale } from '@/lib/i18n';
import { localePrefix } from '@/lib/i18n';
import act from '@/components/press/act/Act.module.css';
import { SettingsDesk, SettingsHead, SettingsMessage } from '../SettingsSheet';
import shared from '../Settings.module.css';
import styles from './page.module.css';

function ProfileContent() {
  const params = useParams();
  const router = useRouter();
  const locale: Locale = params?.locale === 'en' ? 'en' : 'he';
  const t = PROFILE_COPY[locale];
  const { isAuthenticated, isLoading, refreshSession } = useAuth();

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [dataLoading, setDataLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [shakeTick, setShakeTick] = useState(0);

  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [phone, setPhone] = useState('');
  const [city, setCity] = useState('');

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.push(
        `${localePrefix(locale)}/sign-in?redirect=${localePrefix(locale)}/settings/profile`
      );
      return;
    }

    const fetchData = async () => {
      try {
        const response = await fetch('/api/user/profile');
        if (response.ok) {
          const { profile: p } = (await response.json()) as { profile: UserProfile };
          setProfile(p);
          setFirstName(p.firstName ?? '');
          setLastName(p.lastName ?? '');
          setPhone(p.phone ?? '');
          setCity(p.city ?? '');
        } else {
          setErrorMessage(t.loadError);
        }
      } catch {
        setErrorMessage(t.loadError);
      } finally {
        setDataLoading(false);
      }
    };

    if (isAuthenticated) {
      fetchData();
    }
  }, [isLoading, isAuthenticated, router, locale, t.loadError]);

  const handleSave = async () => {
    setSaving(true);
    setSuccessMessage(null);
    setErrorMessage(null);
    try {
      const response = await fetch('/api/user/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          phone: phone.trim(),
          city: city.trim(),
        }),
      });

      if (response.ok) {
        const { profile: p } = (await response.json()) as { profile: UserProfile };
        setProfile(p);
        setSuccessMessage(t.saveSuccess);
        await refreshSession();
      } else {
        const err = await response.json().catch(() => ({}));
        setErrorMessage(err.error || t.saveError);
        setShakeTick((tick) => tick + 1);
      }
    } catch {
      setErrorMessage(t.saveError);
      setShakeTick((tick) => tick + 1);
    } finally {
      setSaving(false);
    }
  };

  const plate = BENTO_COPY[locale].slab;

  if (isLoading || dataLoading) {
    return <FlowLoading page="settings-profile" label={t.loading} plate={plate} />;
  }

  return (
    <BentoMain page="settings-profile">
      <SettingsDesk
        page="profile"
        locale={locale}
        label={t.kicker}
        plate={plate}
        context={
          <>
            {/* Avatar - read-only, sourced from Google */}
            <section className={styles.avatarCard}>
              <span className={styles.avatarWrap} aria-hidden>
                {profile?.avatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={profile.avatarUrl} alt="" className={styles.avatarImg} />
                ) : (
                  <span className={styles.avatarFallback}>
                    {(firstName || profile?.email || '?').charAt(0).toUpperCase()}
                  </span>
                )}
              </span>
              <div className={styles.avatarText}>
                <TitleSm as="h2">{t.avatarTitle}</TitleSm>
                <p className={act.note}>{t.avatarNote}</p>
              </div>
            </section>

            <div className={act.actions}>
              <NewsButton
                variant="outline"
                size="md"
                onClick={() => router.push(`${localePrefix(locale)}/dashboard`)}
                trailing={<span aria-hidden>{t.backArrow}</span>}
              >
                {t.backToDashboard}
              </NewsButton>
            </div>
          </>
        }
      >
        <SettingsHead
          kicker={t.kicker}
          title={
            <>
              {t.titleLead} <span className={act.red}>{t.titleRed}</span>
            </>
          }
          standfirst={t.standfirst}
        />

        {successMessage && (
          <SettingsMessage
            tone="ok"
            text={successMessage}
            dismissLabel={t.dismissLabel}
            onDismiss={() => setSuccessMessage(null)}
          />
        )}

        {errorMessage && (
          <SettingsMessage
            tone="error"
            text={errorMessage}
            dismissLabel={t.dismissLabel}
            onDismiss={() => setErrorMessage(null)}
          />
        )}

        {/* Form */}
        <PressFormCard className={`${shared.form} ${styles.formCard}`} shakeSignal={shakeTick}>
          <div data-field>
            <PressInput
              type="text"
              label={t.firstNameLabel}
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              autoComplete="given-name"
            />
          </div>
          <div data-field>
            <PressInput
              type="text"
              label={t.lastNameLabel}
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
              autoComplete="family-name"
            />
          </div>
          <div data-field>
            <PressInput
              type="tel"
              inputMode="tel"
              label={t.phoneLabel}
              placeholder="050-0000000"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              autoComplete="tel"
            />
          </div>
          <div data-field>
            <PressInput
              type="text"
              label={t.cityLabel}
              placeholder={t.cityPlaceholder}
              hint={t.cityHint}
              value={city}
              onChange={(e) => setCity(e.target.value)}
              autoComplete="address-level2"
            />
          </div>

          <div className={`${act.actions} ${styles.formActions}`} data-field>
            <NewsButton variant="red" size="lg" onClick={handleSave} disabled={saving}>
              {saving ? t.saving : t.save}
            </NewsButton>
          </div>
        </PressFormCard>
      </SettingsDesk>
    </BentoMain>
  );
}

// Cast Suspense for React 19 type compatibility
const SuspenseWrapper = Suspense as any;

export default function ProfileSettingsPage() {
  const params = useParams();
  const locale: Locale = params?.locale === 'en' ? 'en' : 'he';
  const t = PROFILE_COPY[locale];
  return (
    <SuspenseWrapper
      fallback={
        <FlowLoading page="settings-profile" label={t.loading} plate={BENTO_COPY[locale].slab} />
      }
    >
      <ProfileContent />
    </SuspenseWrapper>
  );
}
