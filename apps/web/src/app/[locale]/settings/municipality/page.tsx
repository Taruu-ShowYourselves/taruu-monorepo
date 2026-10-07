'use client';

import { Suspense, useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useAuth } from '@/providers/AuthProvider';
import { NewsButton } from '@/components/press/NewsButton';
import { PressAutocomplete, MuiPressProvider } from '@/components/press/PressAutocomplete';
import { PressFormCard } from '@/components/press/PressForm';
import { MUNICIPALITIES } from '@sync/shared';
import type { UserProfile } from '@sync/shared';
import { BENTO_COPY } from '@sync/civic/press/Bento.copy';
import { MUNICIPALITY_COPY } from '@sync/civic/press/ActSettings.copy';
import { BentoMain } from '@/components/press/bento/BentoChrome';
import { Kicker } from '@/components/press/bento/type';
import { FlowLoading } from '@/components/press/act/ActTiles';
import type { Locale } from '@/lib/i18n';
import { localePrefix } from '@/lib/i18n';
import act from '@/components/press/act/Act.module.css';
import { SettingsDesk, SettingsHead, SettingsMessage } from '../SettingsSheet';
import shared from '../Settings.module.css';
import styles from './page.module.css';

const MUNICIPALITY_OPTIONS = MUNICIPALITIES.map((m) => ({ value: m, label: m }));

function MunicipalityContent() {
  const params = useParams();
  const router = useRouter();
  const locale: Locale = params?.locale === 'en' ? 'en' : 'he';
  const t = MUNICIPALITY_COPY[locale];
  const { isAuthenticated, isLoading, refreshSession } = useAuth();

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [dataLoading, setDataLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [municipality, setMunicipality] = useState('');

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.push(
        `${localePrefix(locale)}/sign-in?redirect=${localePrefix(locale)}/settings/municipality`
      );
      return;
    }

    const fetchData = async () => {
      try {
        const response = await fetch('/api/user/profile');
        if (response.ok) {
          const { profile: p } = (await response.json()) as { profile: UserProfile };
          setProfile(p);
          setMunicipality(p.municipality ?? '');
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
    if (!municipality) return;
    setSaving(true);
    setSuccessMessage(null);
    setErrorMessage(null);
    try {
      const response = await fetch('/api/user/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ municipality }),
      });

      if (response.ok) {
        const { profile: p } = (await response.json()) as { profile: UserProfile };
        setProfile(p);
        setSuccessMessage(t.saveSuccess);
        await refreshSession();
      } else {
        const err = await response.json().catch(() => ({}));
        setErrorMessage(err.error || t.saveError);
      }
    } catch {
      setErrorMessage(t.saveError);
    } finally {
      setSaving(false);
    }
  };

  const plate = BENTO_COPY[locale].plates[2];

  if (isLoading || dataLoading) {
    return <FlowLoading page="settings-municipality" label={t.loading} plate={plate} />;
  }

  const changed = municipality !== (profile?.municipality ?? '');
  const saved = profile?.municipality ?? '';

  return (
    <BentoMain page="settings-municipality">
      <SettingsDesk
        page="municipality"
        locale={locale}
        label={t.kicker}
        plate={plate}
        context={
          <>
            <div className={styles.saved}>
              <Kicker>{t.savedKicker}</Kicker>
              {saved ? (
                <p className={styles.savedName}>{saved}</p>
              ) : (
                <p className={act.note}>{t.savedEmpty}</p>
              )}
              {changed && municipality ? <p className={act.note}>{t.unsavedNote}</p> : null}
            </div>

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

        <MuiPressProvider>
          <PressFormCard className={shared.form}>
            <div data-field className={styles.field}>
              <PressAutocomplete
                label={t.fieldLabel}
                placeholder={t.fieldPlaceholder}
                noOptionsText={t.noOptions}
                options={MUNICIPALITY_OPTIONS}
                value={municipality}
                onChange={setMunicipality}
                locale={locale}
              />
            </div>

            <div className={`${act.actions} ${styles.formActions}`} data-field>
              <NewsButton
                variant="red"
                size="lg"
                onClick={handleSave}
                disabled={saving || !municipality || !changed}
              >
                {saving ? t.saving : t.save}
              </NewsButton>
            </div>
          </PressFormCard>
        </MuiPressProvider>
      </SettingsDesk>
    </BentoMain>
  );
}

// Cast Suspense for React 19 type compatibility
const SuspenseWrapper = Suspense as any;

export default function MunicipalitySettingsPage() {
  const params = useParams();
  const locale: Locale = params?.locale === 'en' ? 'en' : 'he';
  const t = MUNICIPALITY_COPY[locale];
  return (
    <SuspenseWrapper
      fallback={
        <FlowLoading
          page="settings-municipality"
          label={t.loading}
          plate={BENTO_COPY[locale].plates[2]}
        />
      }
    >
      <MunicipalityContent />
    </SuspenseWrapper>
  );
}
