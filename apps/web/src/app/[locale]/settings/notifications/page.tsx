'use client';

import { Suspense, useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useAuth } from '@/providers/AuthProvider';
import { NewsButton } from '@/components/press/NewsButton';
import { Segmented } from '@/components/press/Segmented/Segmented';
import type { NotificationSettings, UserProfile } from '@sync/shared';
import { BENTO_COPY } from '@sync/civic/press/Bento.copy';
import { NOTIFICATIONS_COPY } from '@sync/civic/press/ActSettings.copy';
import { BentoMain } from '@/components/press/bento/BentoChrome';
import { Kicker } from '@/components/press/bento/type';
import { FlowLoading } from '@/components/press/act/ActTiles';
import type { Locale } from '@/lib/i18n';
import { localePrefix } from '@/lib/i18n';
import act from '@/components/press/act/Act.module.css';
import { SettingsDesk, SettingsHead, SettingsMessage } from '../SettingsSheet';
import styles from './page.module.css';

const DEFAULT_SETTINGS: NotificationSettings = {
  newVotes: true,
  voteEnding: true,
  voteResults: true,
  marketing: false,
};

function NotificationsContent() {
  const params = useParams();
  const router = useRouter();
  const locale: Locale = params?.locale === 'en' ? 'en' : 'he';
  const t = NOTIFICATIONS_COPY[locale];
  const { isAuthenticated, isLoading, refreshSession } = useAuth();

  const [dataLoading, setDataLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [settings, setSettings] = useState<NotificationSettings>(DEFAULT_SETTINGS);

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.push(
        `${localePrefix(locale)}/sign-in?redirect=${localePrefix(locale)}/settings/notifications`
      );
      return;
    }

    const fetchData = async () => {
      try {
        const response = await fetch('/api/user/profile');
        if (response.ok) {
          const { profile: p } = (await response.json()) as { profile: UserProfile };
          setSettings({ ...DEFAULT_SETTINGS, ...(p.notificationSettings ?? {}) });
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

  const toggle = (key: keyof NotificationSettings, next: 'on' | 'off') => {
    setSettings((prev) => ({ ...prev, [key]: next === 'on' }));
  };

  const handleSave = async () => {
    setSaving(true);
    setSuccessMessage(null);
    setErrorMessage(null);
    try {
      const response = await fetch('/api/user/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ notificationSettings: settings }),
      });

      if (response.ok) {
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

  const plate = BENTO_COPY[locale].plates[0];

  if (isLoading || dataLoading) {
    return <FlowLoading page="settings-notifications" label={t.loading} plate={plate} />;
  }

  const switchedOn = t.rows.filter((row) => settings[row.key]).length;

  return (
    <BentoMain page="settings-notifications">
      <SettingsDesk
        page="notifications"
        locale={locale}
        label={t.kicker}
        plate={plate}
        context={
          <>
            <div className={styles.tally}>
              <Kicker>{t.onKicker}</Kicker>
              <p className={styles.tallyFigure}>
                {switchedOn}
                <span className={styles.tallyOf}>
                  {t.onOf} {t.rows.length}
                </span>
              </p>
              <p className={act.note}>{t.saveNote}</p>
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
              {t.titleLead}
              <span className={act.red}>{t.titleRed}</span>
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

        <section className={styles.formCard}>
          <ul className={styles.rows}>
            {t.rows.map((row) => (
              <li key={row.key} className={styles.row}>
                <div className={styles.rowText}>
                  <h2 className={styles.rowTitle}>{row.label}</h2>
                  <p className={styles.rowDescription}>{row.description}</p>
                </div>
                <Segmented
                  segments={t.toggleSegments}
                  value={settings[row.key] ? 'on' : 'off'}
                  onChange={(next) => toggle(row.key, next)}
                  variant="ink"
                  aria-label={row.label}
                  className={styles.toggle}
                />
              </li>
            ))}
          </ul>

          <div className={`${act.actions} ${styles.formActions}`}>
            <NewsButton variant="red" size="lg" onClick={handleSave} disabled={saving}>
              {saving ? t.saving : t.save}
            </NewsButton>
          </div>
        </section>
      </SettingsDesk>
    </BentoMain>
  );
}

// Cast Suspense for React 19 type compatibility
const SuspenseWrapper = Suspense as any;

export default function NotificationsSettingsPage() {
  const params = useParams();
  const locale: Locale = params?.locale === 'en' ? 'en' : 'he';
  const t = NOTIFICATIONS_COPY[locale];
  return (
    <SuspenseWrapper
      fallback={
        <FlowLoading page="settings-notifications" label={t.loading} plate={BENTO_COPY[locale].plates[0]} />
      }
    >
      <NotificationsContent />
    </SuspenseWrapper>
  );
}
