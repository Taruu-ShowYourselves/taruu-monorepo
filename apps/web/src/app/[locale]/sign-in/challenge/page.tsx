'use client';

/**
 * MFA login challenge (engineering model §5.5, canonical §11).
 *
 * Reached from the sign-in flow when the callback answered MFA_REQUIRED. At
 * this point NO session exists - only the httpOnly sync-mfa-pending cookie.
 * The user submits a 6-digit authenticator code (or toggles to a recovery
 * code); success stores the minted tokens and continues to the dashboard.
 * An expired/exhausted challenge restarts the login.
 *
 * Printed in `notch` (docs/SITE_BENTO.md §5): the code form in the slab, why
 * the step is asked on ink, the plate, and the way back to sign-in.
 */

import { useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { BENTO_COPY } from '@sync/civic/press/Bento.copy';
import { CHALLENGE_COPY } from '@sync/civic/press/ActAuth.copy';
import { BentoMain } from '@/components/press/bento/BentoChrome';
import { PlateTile } from '@/components/press/bento/PlateTile';
import { Sheet } from '@/components/press/bento/Sheet';
import { Tile } from '@/components/press/bento/Tile';
import { Action, Cta, Lede, Tag, Title, TitleSm, ctaClass } from '@/components/press/bento/type';
import { useAuthStore } from '@/stores/authStore';
import { localePath, type Locale } from '@/lib/i18n';
import { takeReturn } from '@/lib/auth/postAuthReturn';
import act from '@/components/press/act/Act.module.css';
import styles from './page.module.css';

type Mode = 'totp' | 'recovery';

/** Codes after which the only way forward is a fresh login. */
const RESTART_CODES = new Set([
  'CHALLENGE_EXPIRED',
  'CHALLENGE_REPLAYED',
  'CHALLENGE_EXHAUSTED',
  'NO_PENDING_CHALLENGE',
  'INVALID_CHALLENGE',
]);

export default function ChallengePage() {
  const router = useRouter();
  const { locale: rawLocale } = useParams<{ locale: string }>();
  const locale: Locale = rawLocale === 'en' ? 'en' : 'he';
  const t = CHALLENGE_COPY[locale];
  const errorMessages: Readonly<Record<string, string>> = t.errors;
  const { setTokens, setUser } = useAuthStore();
  const [mode, setMode] = useState<Mode>('totp');
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [mustRestart, setMustRestart] = useState(false);
  const [attemptsRemaining, setAttemptsRemaining] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (submitting || !code.trim()) return;
    setSubmitting(true);
    setError(null);

    try {
      const response = await fetch('/api/auth/mfa/verify', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: code.trim() }),
      });
      const data = await response.json();

      if (response.ok && data.success) {
        setTokens(data.accessToken, data.refreshToken, data.expiresAt);
        if (data.user) setUser(data.user);
        router.push(takeReturn(localePath(locale, '/dashboard')));
        return;
      }

      const messageCode = typeof data.code === 'string' ? data.code : 'INVALID_CODE';
      setError(errorMessages[messageCode] ?? errorMessages.INVALID_CODE);
      if (RESTART_CODES.has(messageCode)) setMustRestart(true);
      if (typeof data.attemptsRemaining === 'number') {
        setAttemptsRemaining(data.attemptsRemaining);
      }
      setCode('');
    } catch {
      setError(t.transient);
    } finally {
      setSubmitting(false);
    }
  }

  const plate = BENTO_COPY[locale].plates[2];
  const [whyFirst, whySecond, whyThird] = t.why;

  return (
    <BentoMain page="sign-in-challenge">
      <Sheet composition="notch" label={t.kicker}>
        <Tile area="slab" kind="paper" mark={1} className={styles.desk}>
          <Tag dot>{t.kicker}</Tag>
          <Title as="h1" className={styles.title}>
            {t.title}
          </Title>
          <Lede className={styles.prompt}>{mode === 'totp' ? t.totpPrompt : t.recoveryPrompt}</Lede>

          <form onSubmit={submit} className={styles.form}>
            <label htmlFor="mfa-code" className={styles.label}>
              {t.codeLabel}
            </label>
            <input
              id="mfa-code"
              className={styles.codeInput}
              data-mode={mode}
              type="text"
              inputMode={mode === 'totp' ? 'numeric' : 'text'}
              autoComplete="one-time-code"
              autoFocus
              dir="ltr"
              maxLength={mode === 'totp' ? 6 : 24}
              placeholder={mode === 'totp' ? '000000' : 'XXXX-XXXX-XXXX-XXXX'}
              value={code}
              onChange={(e) => setCode(e.target.value)}
              disabled={submitting || mustRestart}
            />

            {error && (
              <p className={`${act.alert} ${styles.error}`} role="alert">
                <span aria-hidden>✕</span>
                {error}
              </p>
            )}
            {attemptsRemaining !== null && !mustRestart && (
              <p className={styles.attempts}>{t.attemptsLeft.replace('{n}', String(attemptsRemaining))}</p>
            )}

            <div className={`${act.actions} ${styles.submitRow}`}>
              {mustRestart ? (
                <Link href={localePath(locale, '/sign-in')} className={ctaClass} data-tone="primary">
                  {t.restart}
                </Link>
              ) : (
                <Action type="submit" tone="primary" disabled={submitting || !code.trim()}>
                  {submitting ? t.submitting : t.submit}
                </Action>
              )}
            </div>
          </form>

          {!mustRestart && (
            <button
              type="button"
              className={styles.toggle}
              onClick={() => {
                setMode(mode === 'totp' ? 'recovery' : 'totp');
                setCode('');
                setError(null);
              }}
            >
              {mode === 'totp' ? t.toRecovery : t.toTotp}
            </button>
          )}
        </Tile>

        <Tile area="a" kind="ink" mark={2} className={styles.why}>
          <TitleSm as="h2">{t.whyTitle}</TitleSm>
          <ul className={act.rows}>
            <li>
              <i className={act.dot} aria-hidden />
              {whyFirst}
            </li>
            <li>
              <i className={act.dot} aria-hidden />
              {whySecond}
            </li>
          </ul>
        </Tile>

        <PlateTile area="b" plate={plate} mark={3} className={act.plate} />

        <Tile area="c" kind="paper" mark={4} className={styles.door}>
          <p className={act.note}>{whyThird}</p>
          <Cta href={localePath(locale, '/sign-in')} tone="secondary" onward>
            {t.restart}
          </Cta>
        </Tile>
      </Sheet>
    </BentoMain>
  );
}
