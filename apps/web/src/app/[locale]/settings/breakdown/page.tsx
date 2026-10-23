'use client';

import { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  DECLARED_DIMENSIONS,
  DIMENSIONS,
  DOCUMENT_DIMENSIONS,
  FROM_DOCUMENT,
  heldAnswersOf,
  type DimensionId,
  type StoredAnswers,
} from '@sync/civic/living-consensus/breakdown';
import { countOf, formatCivicDate } from '@sync/civic/living-consensus/civic-format';
import {
  BREAKDOWN_SETTINGS_COPY,
  type BreakdownSettingsCopy,
} from '@sync/civic/press/ActSettings.copy';
import { BENTO_COPY } from '@sync/civic/press/Bento.copy';
import { BREAKDOWN_COPY, valueLabel, type BreakdownCopy } from '@sync/civic/press/Breakdown.copy';
import { noticeText, withFloor } from '@sync/civic/press/BreakdownNotice.copy';
import { useAuth } from '@/providers/AuthProvider';
import { NewsButton } from '@/components/press/NewsButton';
import { BentoMain } from '@/components/press/bento/BentoChrome';
import { srOnlyClass } from '@/components/press/bento/parts';
import { Kicker, TitleSm } from '@/components/press/bento/type';
import { FlowLoading } from '@/components/press/act/ActTiles';
import { localePrefix, navHref, type Locale } from '@/lib/i18n';
import type { Saved, VoterProfileView, Withdrawn } from '@/server/app/voter-profile/voter-profile';
import act from '@/components/press/act/Act.module.css';
import { SettingsDesk, SettingsHead, SettingsMessage } from '../SettingsSheet';
import styles from './page.module.css';

const ENDPOINT = '/api/user/voter-profile';

type Message = { readonly tone: 'ok' | 'error'; readonly text: string } | null;

/** The choices as the form holds them: a declared value, `document`, or no key. */
type Choices = Readonly<Record<string, string>>;

/**
 * The choices a save sends: those the notice covers, "prefer not to say" as
 * none. An answer kept under an older notice that this one does not cover
 * is not sent, so the save replaces it with nothing.
 */
const sentOf = (choices: Choices, covers: readonly DimensionId[]): StoredAnswers =>
  Object.fromEntries(
    Object.entries(choices).filter(
      ([id, value]) => value !== '' && covers.some((covered) => covered === id)
    )
  );

/**
 * Each answer the row keeps, in words and in the table's order: a choice the
 * table still takes by its label, anything else in its stored words, marked
 * as no longer asked.
 */
function keptLines(
  stored: StoredAnswers,
  t: BreakdownSettingsCopy,
  b: BreakdownCopy
): readonly { readonly id: string; readonly line: string }[] {
  const held: Readonly<Record<string, string | undefined>> = heldAnswersOf(stored);
  const rank = (id: string) => {
    const at = DIMENSIONS.findIndex((dimension) => dimension.id === id);
    return at === -1 ? DIMENSIONS.length : at;
  };
  return Object.entries(stored)
    .sort(([first], [second]) => rank(first) - rank(second))
    .map(([id, value]) => {
      const dimension = DIMENSIONS.find((each) => each.id === id);
      if (dimension === undefined || held[id] !== value) {
        return { id, line: t.retired(dimension ? b.dimensions[dimension.id] : id, value) };
      }
      const shown = value === FROM_DOCUMENT ? t.fromDocument : valueLabel(b, dimension.id, value);
      return { id, line: `${b.dimensions[dimension.id]}: ${shown}` };
    });
}

/** The box starts ticked only for a consent that counts under the notice the page asks under. */
const consentHeld = (view: VoterProfileView): boolean =>
  view.profile !== null &&
  view.notice?.status === 'approved' &&
  view.profile.consentVersion === view.notice.version &&
  view.profile.counted.length > 0;

/**
 * The breakdown's questions (docs/LIVE_TALLY.md §4.2): the notice in full,
 * then one unticked box for the consent, each question the notice covers
 * starting at "prefer not to say" (or at the resident's own answer), the age
 * box, and the way to withdraw behind a second, inline question. Nothing is
 * sent without the box. While no notice is approved the notice prints and
 * the questions stay closed; the way to withdraw prints whenever a row is
 * kept, whatever the notices say.
 */
function BreakdownContent() {
  const params = useParams();
  const router = useRouter();
  const locale: Locale = params?.locale === 'en' ? 'en' : 'he';
  const t = BREAKDOWN_SETTINGS_COPY[locale];
  const b = BREAKDOWN_COPY[locale];
  const { isAuthenticated, isLoading } = useAuth();

  const [view, setView] = useState<VoterProfileView | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [consent, setConsent] = useState(false);
  const [choices, setChoices] = useState<Choices>({});
  const [busy, setBusy] = useState<'save' | 'withdraw' | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [message, setMessage] = useState<Message>(null);

  const settle = useCallback((read: VoterProfileView) => {
    setView(read);
    setConsent(consentHeld(read));
    setChoices(heldAnswersOf(read.profile?.answers));
  }, []);

  useEffect(() => {
    if (isLoading) return;
    if (!isAuthenticated) {
      router.push(
        `${localePrefix(locale)}/sign-in?redirect=${localePrefix(locale)}/settings/breakdown`
      );
      return;
    }
    const controller = new AbortController();
    fetch(ENDPOINT, { cache: 'no-store', signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error(String(response.status));
        settle((await response.json()) as VoterProfileView);
      })
      .catch(() => {
        if (!controller.signal.aborted) setLoadFailed(true);
      });
    return () => controller.abort();
  }, [isLoading, isAuthenticated, router, locale, settle]);

  const choose = (id: string, value: string) => setChoices((held) => ({ ...held, [id]: value }));

  const save = async () => {
    const notice = view?.notice;
    if (!view || !notice || !consent) return;
    const answers = sentOf(choices, notice.covers);
    setBusy('save');
    setMessage(null);
    try {
      const response = await fetch(ENDPOINT, {
        method: 'PUT',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          consentVersion: notice.version,
          answers,
          revision: view.revision,
        }),
      });
      if (response.ok) {
        const saved = (await response.json()) as Saved;
        setView({
          ...view,
          revision: saved.revision,
          profile: {
            answers,
            consentVersion: notice.version,
            consentAt: saved.consentAt,
            counted: notice.covers,
          },
        });
        setChoices(answers);
        setMessage({ tone: 'ok', text: t.saved });
      } else {
        setMessage({ tone: 'error', text: response.status === 409 ? t.stale : t.saveError });
      }
    } catch {
      setMessage({ tone: 'error', text: t.saveError });
    } finally {
      setBusy(null);
    }
  };

  const withdraw = async () => {
    if (!view) return;
    setBusy('withdraw');
    setMessage(null);
    try {
      const response = await fetch(ENDPOINT, { method: 'DELETE', cache: 'no-store' });
      if (!response.ok) throw new Error(String(response.status));
      const withdrawn = (await response.json()) as Withdrawn;
      settle({ ...view, revision: withdrawn.revision, profile: null });
      setConfirming(false);
      setMessage({ tone: 'ok', text: t.withdrawn });
    } catch {
      setMessage({ tone: 'error', text: t.withdrawError });
    } finally {
      setBusy(null);
    }
  };

  const plate = BENTO_COPY[locale].slab;
  if (isLoading || (!view && !loadFailed)) {
    return <FlowLoading page="settings-breakdown" label={t.loading} plate={plate} />;
  }

  const notice = view?.notice ?? null;
  const text = notice ? noticeText(notice.version, locale) : null;
  const floor = countOf(view?.floor ?? 0, locale);
  const open = notice?.status === 'approved' && text !== null;
  const covered = <T extends { readonly id: DimensionId }>(dimensions: readonly T[]) =>
    dimensions.filter((dimension) => notice?.covers.some((id) => id === dimension.id));
  const profile = view?.profile ?? null;
  const since = profile ? formatCivicDate(profile.consentAt, locale) : null;
  const status =
    profile === null
      ? t.notCounted
      : profile.counted.length === 0
        ? open
          ? `${t.lapsed} ${t.consentAgain}`
          : t.lapsed
        : t.counted(since ?? '');
  // Every answer the row keeps, covered by the notice or not: the right to see it.
  const kept = profile ? keptLines(profile.answers, t, b) : [];

  return (
    <BentoMain page="settings-breakdown">
      <SettingsDesk
        page="breakdown"
        locale={locale}
        label={t.title}
        plate={plate}
        context={
          <>
            <div className={styles.status}>
              <Kicker>{t.statusKicker}</Kicker>
              <p className={styles.statusLine} role="status">
                {status}
              </p>
              {kept.length > 0 && (
                <ul className={styles.kept} aria-label={t.keptLabel}>
                  {kept.map((entry) => (
                    <li key={entry.id}>{entry.line}</li>
                  ))}
                </ul>
              )}
            </div>
            <p className={act.note}>{t.withdrawNote}</p>
          </>
        }
      >
        <SettingsHead kicker={t.kicker} title={t.title} standfirst={t.standfirst} />

        {message && (
          <SettingsMessage
            tone={message.tone}
            text={message.text}
            dismissLabel={t.dismissLabel}
            onDismiss={() => setMessage(null)}
          />
        )}

        {loadFailed ? (
          <p className={act.note} role="alert">
            {t.loadError}
          </p>
        ) : (
          <>
            {text ? (
              <section className={styles.notice} aria-labelledby="breakdown-notice-title">
                <TitleSm as="h2" id="breakdown-notice-title">
                  {text.title}
                </TitleSm>
                {text.sections.map((section) => (
                  <div key={section.heading} className={styles.noticePart}>
                    <h3 className={styles.noticeHeading}>{section.heading}</h3>
                    <p className={styles.noticeBody}>{withFloor(section.body, floor)}</p>
                  </div>
                ))}
              </section>
            ) : (
              <p className={`${act.note} ${styles.draft}`}>{t.noNotice}</p>
            )}

            {text && !open ? <p className={`${act.note} ${styles.draft}`}>{t.draft}</p> : null}

            {open && text ? (
              <div className={styles.form}>
                <label className={styles.box}>
                  <input
                    type="checkbox"
                    checked={consent}
                    disabled={busy !== null}
                    onChange={(event) => setConsent(event.target.checked)}
                  />
                  <span>{text.consent}</span>
                </label>

                {/* Held while a write is on its way, so its answer never overwrites a later choice. */}
                <fieldset className={styles.questions} disabled={!consent || busy !== null}>
                  <legend className={srOnlyClass}>{t.questionsLabel}</legend>
                  {covered(DECLARED_DIMENSIONS).map((dimension) => (
                    <fieldset key={dimension.id} className={styles.question}>
                      <legend className={styles.questionName}>{b.dimensions[dimension.id]}</legend>
                      <div className={styles.choices}>
                        {['', ...dimension.values].map((value) => (
                          <label key={value || 'none'} className={styles.choice}>
                            <input
                              type="radio"
                              name={`breakdown-${dimension.id}`}
                              value={value}
                              checked={(choices[dimension.id] ?? '') === value}
                              onChange={() => choose(dimension.id, value)}
                            />
                            <span>
                              {value === '' ? t.preferNot : valueLabel(b, dimension.id, value)}
                            </span>
                          </label>
                        ))}
                      </div>
                    </fieldset>
                  ))}

                  {covered(DOCUMENT_DIMENSIONS).map((dimension) => (
                    <div key={dimension.id} className={styles.question}>
                      <label className={styles.box}>
                        <input
                          type="checkbox"
                          disabled={!view?.document && choices[dimension.id] !== FROM_DOCUMENT}
                          checked={choices[dimension.id] === FROM_DOCUMENT}
                          onChange={(event) =>
                            choose(dimension.id, event.target.checked ? FROM_DOCUMENT : '')
                          }
                        />
                        <span>{text.ageConsent}</span>
                      </label>
                      {!view?.document && (
                        <p className={act.note}>
                          {t.noDocument}{' '}
                          <Link href={navHref(locale, 'verification')} className={styles.link}>
                            {t.verifyDocument}
                          </Link>
                        </p>
                      )}
                    </div>
                  ))}
                </fieldset>

                <div className={act.actions}>
                  <NewsButton
                    variant="red"
                    size="lg"
                    onClick={save}
                    disabled={!consent || busy !== null}
                  >
                    {busy === 'save' ? t.saving : t.save}
                  </NewsButton>
                </div>
              </div>
            ) : null}

            {profile && (
              <div className={styles.withdraw}>
                {confirming ? (
                  <div className={styles.confirm} role="group" aria-label={t.withdraw}>
                    <p className={styles.confirmQuestion}>{t.withdrawQuestion}</p>
                    <div className={act.actions}>
                      <NewsButton
                        variant="red"
                        size="md"
                        onClick={withdraw}
                        disabled={busy !== null}
                      >
                        {t.withdrawConfirm}
                      </NewsButton>
                      <NewsButton variant="outline" size="md" onClick={() => setConfirming(false)}>
                        {t.withdrawKeep}
                      </NewsButton>
                    </div>
                  </div>
                ) : (
                  <NewsButton variant="outline" size="md" onClick={() => setConfirming(true)}>
                    {t.withdraw}
                  </NewsButton>
                )}
              </div>
            )}
          </>
        )}
      </SettingsDesk>
    </BentoMain>
  );
}

// Cast Suspense for React 19 type compatibility
const SuspenseWrapper = Suspense as any;

export default function BreakdownSettingsPage() {
  const params = useParams();
  const locale: Locale = params?.locale === 'en' ? 'en' : 'he';
  return (
    <SuspenseWrapper
      fallback={
        <FlowLoading
          page="settings-breakdown"
          label={BREAKDOWN_SETTINGS_COPY[locale].loading}
          plate={BENTO_COPY[locale].slab}
        />
      }
    >
      <BreakdownContent />
    </SuspenseWrapper>
  );
}
